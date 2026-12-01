// Client-side checks only improve the experience: the server validates again
// and stays the authority (backend/src/validation.ts).
// Everything from the API is written with textContent: never parsed as HTML.

const $ = (selector) => document.querySelector(selector);

const form = $('#inspect-form');
const networkSelect = $('#network');
const hashInput = $('#hash');
const hashCount = $('#hash-count');
const hashError = $('#hash-error');
const pasteButton = $('#paste');
const inspectButton = $('#inspect');
const resultSection = $('#result');
const statusBox = $('#status');
const statusIcon = $('#status-icon');
const badge = $('#badge');
const message = $('#message');
const steps = $('#steps');
const feeBox = $('#fee');
const feeEth = $('#fee-eth');
const feeFormula = $('#fee-formula');
const details = $('#details');
const checkedAt = $('#checked-at');
const retryButton = $('#retry');

let lastRequest = null;

// ---------- presentation rules per state ----------

const TONE = {
  confirmed_success: 'success',
  confirmed_failure: 'danger',
  invalid_input: 'danger',
  pending: 'info',
  receipt_unavailable: 'warning',
  lookup_failed: 'warning',
  unknown: 'neutral',
  loading: 'neutral',
};

// Progress through Sent -> In a block -> Executed, with a short note per step.
const STEPS = {
  pending: [['done', ''], ['current', 'Waiting'], ['todo', '']],
  confirmed_success: [['done', ''], ['done', ''], ['done', 'Succeeded']],
  confirmed_failure: [['done', ''], ['done', ''], ['failed', 'Reverted']],
  receipt_unavailable: [['done', ''], ['done', ''], ['unknown', 'No receipt yet']],
};

const ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  cross: ['M7 7l10 10', 'M17 7L7 17'],
  clock: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5V12l3 2'],
  alert: ['M12 3.5L2.5 20h19L12 3.5z', 'M12 10v4', 'M12 17h.01'],
  question: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M9.6 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5', 'M12 16.8h.01'],
  offline: ['M3 3l18 18', 'M8.5 16.5a5 5 0 0 1 7 0', 'M5 13a10 10 0 0 1 5-2.7', 'M19 13a10 10 0 0 0-2.6-1.8', 'M12 20h.01'],
};

const STATE_ICON = {
  confirmed_success: 'check',
  confirmed_failure: 'cross',
  invalid_input: 'alert',
  pending: 'clock',
  receipt_unavailable: 'question',
  lookup_failed: 'offline',
  unknown: 'question',
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  for (const d of ICONS[name] ?? []) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// ---------- number formatting (BigInt only, like the backend) ----------

function groupDigits(integerString) {
  return BigInt(integerString).toLocaleString('en-US');
}

function formatUnits(valueString, decimals) {
  const value = BigInt(valueString);
  const base = 10n ** BigInt(decimals);
  const fraction = (value % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (value / base).toLocaleString('en-US') + (fraction ? `.${fraction}` : '');
}

// ---------- hash input ----------

function describeHashProblem(value) {
  if (value.length === 0) return 'Enter a transaction hash.';
  if (!value.startsWith('0x')) return 'A transaction hash starts with 0x.';
  const digits = value.slice(2);
  if (!/^[0-9a-fA-F]*$/.test(digits)) {
    return 'A transaction hash only contains hexadecimal characters (0-9, a-f) after 0x.';
  }
  if (digits.length !== 64) {
    return `A transaction hash has 64 hexadecimal characters after 0x (this one has ${digits.length}).`;
  }
  return null;
}

function updateCounter() {
  const value = hashInput.value.trim();
  const digits = value.startsWith('0x') ? value.length - 2 : value.length;
  hashCount.textContent = `${digits} / 64`;
  hashCount.classList.toggle('is-ok', describeHashProblem(value) === null);
  hashCount.classList.toggle('is-over', digits > 64);
}

function clearFieldError() {
  hashError.hidden = true;
  hashInput.removeAttribute('aria-invalid');
}

hashInput.addEventListener('input', () => {
  updateCounter();
  clearFieldError();
});

pasteButton.addEventListener('click', async () => {
  try {
    hashInput.value = (await navigator.clipboard.readText()).trim();
    updateCounter();
    clearFieldError();
  } catch {
    // Clipboard access refused: let the user paste manually.
  }
  hashInput.focus();
});

// ---------- networks ----------

function option(value, text) {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}

async function loadNetworks() {
  try {
    const response = await fetch('/api/networks');
    if (!response.ok) throw new Error('networks unavailable');
    const networks = await response.json();
    networkSelect.replaceChildren(...networks.map((n) => option(n.id, `${n.name} · chain ${n.chainId}`)));
  } catch {
    networkSelect.replaceChildren(option('', 'Networks unavailable — is the server running?'));
  }
}

// ---------- result rendering ----------

function setStatus(state, label, text) {
  statusBox.className = `status tone-${TONE[state] ?? 'neutral'}`;
  statusIcon.replaceChildren();
  if (state === 'loading') {
    statusIcon.append(Object.assign(document.createElement('span'), { className: 'spinner is-visible' }));
  } else {
    statusIcon.append(icon(STATE_ICON[state] ?? 'question'));
  }
  badge.textContent = label;
  message.textContent = text;
}

function renderSteps(state) {
  const plan = STEPS[state];
  steps.hidden = !plan;
  if (!plan) return;
  steps.querySelectorAll('li').forEach((item, index) => {
    const [status, note] = plan[index];
    item.className = `step is-${status}`;
    item.querySelector('.step-note').textContent = note;
  });
}

function renderFee(result) {
  feeBox.hidden = !result.executionFeeEth;
  if (!result.executionFeeEth) return;
  feeEth.textContent = result.executionFeeEth;
  feeFormula.textContent =
    `${groupDigits(result.gasUsed)} gas × ${formatUnits(result.effectiveGasPriceWei, 9)} gwei` +
    ` = ${groupDigits(result.executionFeeWei)} wei`;
}

function addDetail(label, value, { mono = false, copy = false } = {}) {
  if (value === null || value === undefined) return;
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  const text = document.createElement('span');
  text.textContent = value;
  if (mono) text.className = 'mono';
  description.append(text);

  if (copy) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.textContent = 'Copy';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed';
      }
      setTimeout(() => (button.textContent = 'Copy'), 1500);
    });
    description.append(button);
  }
  details.append(term, description);
}

function renderDetails(result) {
  details.replaceChildren();
  if (result.network) addDetail('Network', `${result.network.name} · chain ${result.network.chainId}`);
  addDetail('Transaction', result.hash, { mono: true, copy: true });
  if (result.blockNumber) addDetail('Block', `#${groupDigits(result.blockNumber)}`);
  if (result.gasUsed) addDetail('Gas used', groupDigits(result.gasUsed));
  if (result.effectiveGasPriceWei) {
    addDetail('Gas price', `${formatUnits(result.effectiveGasPriceWei, 9)} gwei (${groupDigits(result.effectiveGasPriceWei)} wei)`);
  }
}

function showResult(result) {
  resultSection.hidden = false;
  resultSection.classList.remove('is-fresh');
  void resultSection.offsetWidth; // restart the entry animation
  resultSection.classList.add('is-fresh');

  setStatus(result.state, result.label, result.message);
  renderSteps(result.state);
  renderFee(result);
  renderDetails(result);

  checkedAt.textContent = result.state === 'invalid_input' ? '' : `Checked at ${new Date().toLocaleTimeString()}`;
  retryButton.hidden = !result.retryable;
  retryButton.textContent = result.state === 'pending' ? 'Refresh' : 'Retry';
}

function showLoading() {
  // The previous result is cleared so an old answer is never shown as current.
  resultSection.hidden = false;
  setStatus('loading', 'Checking…', 'Asking the node about this transaction.');
  steps.hidden = true;
  feeBox.hidden = true;
  details.replaceChildren();
  checkedAt.textContent = '';
  retryButton.hidden = true;
}

function setBusy(busy) {
  inspectButton.disabled = busy;
  retryButton.disabled = busy;
  inspectButton.classList.toggle('is-busy', busy);
}

// ---------- actions ----------

async function runInspection(request) {
  lastRequest = request;
  setBusy(true);
  showLoading();
  try {
    const response = await fetch('/api/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    showResult(await response.json());
  } catch {
    showResult({
      state: 'lookup_failed',
      label: 'Lookup failed',
      message: 'The inspector API could not be reached. Check that the server is running, then retry.',
      retryable: true,
    });
  } finally {
    setBusy(false);
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const hash = hashInput.value.trim();
  const problem = describeHashProblem(hash);

  if (problem) {
    hashError.textContent = problem;
    hashError.hidden = false;
    hashInput.setAttribute('aria-invalid', 'true');
    lastRequest = null;
    showResult({ state: 'invalid_input', label: 'Invalid input', message: problem, retryable: false });
    hashInput.focus();
    return;
  }

  clearFieldError();
  runInspection({ network: networkSelect.value, hash });
});

retryButton.addEventListener('click', () => {
  if (lastRequest) runInspection(lastRequest);
});

updateCounter();
loadNetworks();
