// DeFi Transaction Inspector — frontend.
// - Client-side checks only improve the experience: the server validates again
//   and stays the authority (backend/src/validation.ts).
// - Everything from the API, the mocks, the user or browser storage is written
//   with textContent: never parsed as HTML.
// - Two views in one page: "/" (home) and "/inspector". Both routes serve this
//   same index.html (fixed list in backend/src/server.ts).

// ===================================================================
// 1. DOM references
// ===================================================================

const $ = (selector) => document.querySelector(selector);

const root = document.documentElement;
const viewHome = $('#view-home');
const viewInspector = $('#view-inspector');
const themeToggle = $('#theme-toggle');

const form = $('#inspect-form');
const networkSelect = $('#network');
const hashInput = $('#hash');
const hashCount = $('#hash-count');
const hashProgressBar = $('#hash-progress-bar');
const hashError = $('#hash-error');
const clearButton = $('#clear');
const pasteButton = $('#paste');
const inspectButton = $('#inspect');
const mockBanner = $('#mock-banner');
const mockText = $('#mock-text');

const emptyState = $('#empty-state');
const resultSection = $('#result');
const statusBox = $('#status');
const statusIcon = $('#status-icon');
const statusCode = $('#status-code');
const statusNetwork = $('#status-network');
const badge = $('#badge');
const message = $('#message');
const steps = $('#steps');
const feeBox = $('#fee');
const feeEth = $('#fee-eth');
const feeFormula = $('#fee-formula');
const feeNote = $('#fee-note');
const skeleton = $('#skeleton');
const details = $('#details');
const nextStep = $('#next-step');
const nextText = $('#next-text');
const autoRefreshRow = $('#auto-refresh-row');
const autoRefresh = $('#auto-refresh');
const autoCountdown = $('#auto-countdown');
const autoBar = $('#auto-bar');
const raw = $('#raw');
const rawJson = $('#raw-json');
const checkedAt = $('#checked-at');
const shareButton = $('#share');
const retryButton = $('#retry');
const fixInputButton = $('#fix-input');

const historySection = $('#history');
const historyList = $('#history-list');
const historyClear = $('#history-clear');

const announcer = $('#announcer');
const toast = $('#toast');

// ===================================================================
// 2. Application state (single source of truth)
// ===================================================================

const app = {
  lastRequest: null,      // { network, hash } of the last inspection sent
  lastState: null,        // state of the result on screen
  requestId: 0,           // increases with every inspection; older answers are ignored
  controller: null,       // AbortController of the inspection in flight
  networks: [],           // public network list from /api/networks
  mockState: null,        // set by ?mock=<state>: answers come from /mocks/<state>.json
  autoTimer: null,        // pending auto-refresh countdown
};

const REQUEST_TIMEOUT_MS = 25_000; // server: 5 s per RPC call, up to 4 calls
const AUTO_REFRESH_SECONDS = 15;   // 4 requests/min, under the server limit of 10/min
const HISTORY_KEY = 'dti-history';
const HISTORY_MAX = 6;

// ===================================================================
// 3. Presentation rules per state
// ===================================================================

const STATES = [
  'confirmed_success', 'confirmed_failure', 'pending', 'receipt_unavailable',
  'unknown', 'lookup_failed', 'invalid_input',
];

const LABELS = {
  confirmed_success: 'Confirmed Success',
  confirmed_failure: 'Confirmed Failure',
  pending: 'Pending',
  receipt_unavailable: 'Receipt unavailable',
  unknown: 'Unknown on this network',
  lookup_failed: 'Lookup failed',
  invalid_input: 'Invalid input',
};

const TONE = {
  confirmed_success: 'success',
  confirmed_failure: 'danger',
  invalid_input: 'invalid',
  pending: 'pending',
  receipt_unavailable: 'receipt',
  lookup_failed: 'lookup',
  unknown: 'neutral',
  loading: 'loading',
};

const STATE_ICON = {
  confirmed_success: 'check',
  confirmed_failure: 'cross',
  invalid_input: 'alert',
  pending: 'clock',
  receipt_unavailable: 'receipt',
  lookup_failed: 'warning',
  unknown: 'search',
};

// Action offered per state (the backend's `retryable` flag agrees with this table).
const ACTION = {
  pending: 'Refresh',
  receipt_unavailable: 'Retry',
  lookup_failed: 'Retry',
};

const NEXT_STEP = {
  confirmed_success: 'Nothing to do: the transaction is in a block and executed successfully on this network.',
  confirmed_failure: 'The transaction is final and will not run again. Check the call or its parameters before sending a new transaction.',
  pending: 'Wait for the next block, then press Refresh, or turn on automatic refresh below.',
  receipt_unavailable: 'The node knows the block but has not served the receipt yet. Retry in a moment; success or failure cannot be told before that.',
  unknown: 'Check that the hash is complete and that the selected network is the one the transaction was sent on.',
  lookup_failed: 'This is a problem reaching the node or the server, not a verdict on the transaction. Retry in a moment.',
  invalid_input: 'Paste the full hash: 0x followed by 64 hexadecimal characters. Nothing was sent to the node.',
};

// Stepper: Signed & sent -> Included in block -> Executed -> Final status.
// Only facts the node confirmed are marked done; unknown steps stay unknown.
function stepPlan(result) {
  const block = result.blockNumber ? `Block #${groupDigits(result.blockNumber)}` : '';
  switch (result.state) {
    case 'confirmed_success':
      return [['done', ''], ['done', block], ['done', ''], ['done', 'Succeeded']];
    case 'confirmed_failure':
      return [['done', ''], ['done', block], ['done', ''], ['failed', 'Reverted']];
    case 'pending':
      return [['done', ''], ['current', 'Waiting'], ['todo', ''], ['todo', '']];
    case 'receipt_unavailable':
      return [['done', ''], ['done', block], ['unknown', 'No receipt'], ['unknown', 'Unknown']];
    case 'unknown':
      return [['unknown', 'Not found'], ['todo', ''], ['todo', ''], ['todo', '']];
    default:
      return null; // lookup_failed, invalid_input: progress is not known
  }
}

const ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  cross: ['M7 7l10 10', 'M17 7L7 17'],
  clock: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5V12l3 2'],
  alert: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 7.5v5.5', 'M12 16.5h.01'],
  warning: ['M12 3.5L2.5 20h19L12 3.5z', 'M12 10v4', 'M12 17h.01'],
  receipt: ['M5 4h14v16H5z', 'M9 10h6', 'M9 14h3'],
  search: ['M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z', 'M16 16l4.5 4.5'],
  question: ['M9.6 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5', 'M12 16.8h.01'],
};

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name] ?? []) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    path.setAttribute('pathLength', '1'); // lets CSS "draw" the stroke (style.css, motion layer)
    svg.append(path);
  }
  return svg;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ===================================================================
// 4. Number formatting (BigInt only, like the backend: no float rounding)
// ===================================================================

const DECIMAL = /^\d+$/;

function groupDigits(integerString) {
  return BigInt(integerString).toLocaleString('en-US');
}

function formatUnits(valueString, decimals) {
  const value = BigInt(valueString);
  const base = 10n ** BigInt(decimals);
  const fraction = (value % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return (value / base).toLocaleString('en-US') + (fraction ? `.${fraction}` : '');
}

function shortHash(hash) {
  return hash.length > 14 ? `${hash.slice(0, 6)}…${hash.slice(-4)}` : hash;
}

function clockTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ===================================================================
// 5. Views and navigation
// ===================================================================

function currentView() {
  return location.pathname === '/inspector' ? 'inspector' : 'home';
}

function showView(view) {
  viewHome.hidden = view !== 'home';
  viewInspector.hidden = view !== 'inspector';
  document.title = view === 'inspector'
    ? 'Transaction Inspector · DeFi Transaction Inspector'
    : 'DeFi Transaction Inspector';
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

// ===================================================================
// 6. Theme: manual choice (saved) overrides the system preference
// ===================================================================

const THEME_KEY = 'dti-theme';
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked (private mode, policy): carry on without it
  }
}

function writeStorage(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not saved; the page still works.
  }
}

function readStoredTheme() {
  const value = readStorage(THEME_KEY);
  return value === 'light' || value === 'dark' ? value : null;
}

function effectiveTheme() {
  return root.dataset.theme ?? (darkQuery.matches ? 'dark' : 'light');
}

function setTheme(theme) {
  if (theme) root.dataset.theme = theme;
  else delete root.dataset.theme;
  const mode = effectiveTheme();
  themeToggle.dataset.mode = mode;
  themeToggle.setAttribute('aria-pressed', String(mode === 'dark'));
  themeToggle.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
}

themeToggle.addEventListener('click', (event) => {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  writeStorage(THEME_KEY, next);
  if (!document.startViewTransition || reducedMotion.matches) {
    setTheme(next);
    return;
  }
  // Circular reveal from the button (pointer position, or the button centre for keyboard use).
  const box = themeToggle.getBoundingClientRect();
  const x = event.clientX || box.left + box.width / 2;
  const y = event.clientY || box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add('theme-switching'); // scopes the CSS that replaces the default cross-fade
  const transition = document.startViewTransition(() => setTheme(next));
  transition.finished.finally(() => root.classList.remove('theme-switching'));
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 550, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => {});
});

darkQuery.addEventListener('change', () => {
  if (!readStoredTheme()) setTheme(null);
});

// ===================================================================
// 7. Hash input and validation
// ===================================================================

const HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

function describeHashProblem(value) {
  if (value.length === 0) return 'Enter a transaction hash.';
  if (!value.startsWith('0x')) {
    return /^[0-9a-fA-F]{64}$/.test(value)
      ? 'A transaction hash starts with 0x: add it in front of these 64 characters.'
      : `A transaction hash starts with 0x (expected 66 characters, this one has ${value.length}).`;
  }
  const digits = value.slice(2);
  if (!/^[0-9a-fA-F]*$/.test(digits)) {
    return 'A transaction hash only contains hexadecimal characters (0-9, a-f) after 0x.';
  }
  if (digits.length < 64) {
    return `Too short: a transaction hash has 64 hexadecimal characters after 0x (this one has ${digits.length}).`;
  }
  if (digits.length > 64) {
    return `Too long: a transaction hash has 64 hexadecimal characters after 0x (this one has ${digits.length}).`;
  }
  return null;
}

function validateHash(value) {
  const problem = describeHashProblem(value);
  return problem ? { ok: false, problem } : { ok: true, hash: value };
}

function updateCounter() {
  const value = hashInput.value.trim();
  const digits = value.startsWith('0x') ? value.length - 2 : value.length;
  hashCount.textContent = `${digits} / 64`;
  hashCount.classList.toggle('is-ok', HASH_PATTERN.test(value));
  hashCount.classList.toggle('is-over', digits > 64);
  hashProgressBar.style.setProperty('--p', String(Math.min(digits, 64) / 64));
  hashProgressBar.classList.toggle('is-ok', HASH_PATTERN.test(value));
  hashProgressBar.classList.toggle('is-over', digits > 64);
  clearButton.hidden = hashInput.value.length === 0;
}

function clearFieldError() {
  hashError.hidden = true;
  hashError.textContent = '';
  hashInput.removeAttribute('aria-invalid');
}

function showFieldError(problem) {
  hashError.textContent = problem;
  hashError.hidden = false;
  hashInput.setAttribute('aria-invalid', 'true');
  replayAnimation(hashInput.closest('.input-wrap'), 'is-shaking');
}

hashInput.addEventListener('input', () => {
  updateCounter();
  clearFieldError();
});

clearButton.addEventListener('click', () => {
  hashInput.value = '';
  updateCounter();
  clearFieldError();
  hashInput.focus();
});

pasteButton.addEventListener('click', async () => {
  try {
    hashInput.value = (await navigator.clipboard.readText()).trim();
    updateCounter();
    clearFieldError();
  } catch {
    showToast('Paste was blocked by the browser: use Ctrl+V / ⌘V.');
  }
  hashInput.focus();
});

// "/" jumps to the hash field (like many explorers), unless the user is typing.
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  if (viewInspector.hidden) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  event.preventDefault();
  hashInput.focus();
  hashInput.select();
});

// ===================================================================
// 8. Networks
// ===================================================================

function option(value, text) {
  const node = document.createElement('option');
  node.value = value;
  node.textContent = text;
  return node;
}

function isPublicNetwork(n) {
  return n && typeof n.id === 'string' && typeof n.name === 'string' && Number.isInteger(n.chainId);
}

function networkById(id) {
  return app.networks.find((n) => n.id === id) ?? null;
}

async function loadNetworks() {
  try {
    const response = await fetch('/api/networks');
    if (!response.ok) throw new Error('networks unavailable');
    const list = await response.json();
    app.networks = Array.isArray(list) ? list.filter(isPublicNetwork) : [];
    if (app.networks.length === 0) throw new Error('no network');
    networkSelect.replaceChildren(...app.networks.map((n) => option(n.id, `${n.name} · chain ${n.chainId}`)));
  } catch {
    networkSelect.replaceChildren(option('', 'Networks unavailable — is the server running?'));
  }
}

// ===================================================================
// 9. API communication
// ===================================================================

class LookupError extends Error {
  constructor(text, body = null) {
    super(text);
    this.body = body;
  }
}

async function fetchInspection(request, signal) {
  // Mock mode: a fixed sample file, read-only, clearly labelled on screen.
  const response = app.mockState
    ? await fetch(`/mocks/${app.mockState}.json`, { signal })
    : await fetch('/api/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    });

  let body;
  try {
    body = await response.json();
  } catch {
    throw new LookupError(`The server's answer could not be read (HTTP ${response.status}). Retry in a moment.`);
  }
  // 400 / 429 / 503 carry a normal state in their body; other errors do not.
  const result = normalizeApiResponse(body);
  if (!result) {
    throw new LookupError(response.ok
      ? 'The server sent an unexpected answer. Retry in a moment.'
      : `The inspector returned an error (HTTP ${response.status}). Retry in a moment.`, body);
  }
  return { result, body, status: response.status };
}

// ===================================================================
// 10. Response normalization: keep only fields with the expected shape
// ===================================================================

function decimalOrNull(value) {
  return typeof value === 'string' && DECIMAL.test(value) ? value : null;
}

function normalizeApiResponse(data) {
  if (!data || typeof data !== 'object' || !STATES.includes(data.state)) return null;
  const state = data.state;
  return {
    state,
    label: LABELS[state],
    message: typeof data.message === 'string' && data.message ? data.message : LABELS[state],
    network: isPublicNetwork(data.network)
      ? { id: data.network.id, name: data.network.name, chainId: data.network.chainId }
      : null,
    hash: typeof data.hash === 'string' && HASH_PATTERN.test(data.hash) ? data.hash : null,
    blockNumber: decimalOrNull(data.blockNumber),
    gasUsed: decimalOrNull(data.gasUsed),
    effectiveGasPriceWei: decimalOrNull(data.effectiveGasPriceWei),
    executionFeeWei: decimalOrNull(data.executionFeeWei),
    executionFeeEth: typeof data.executionFeeEth === 'string' && /^\d+(\.\d+)?$/.test(data.executionFeeEth)
      ? data.executionFeeEth
      : null,
    retryable: data.retryable === true,
  };
}

function emptyResult(state, text, network, hash) {
  return {
    state, label: LABELS[state], message: text, network, hash,
    blockNumber: null, gasUsed: null, effectiveGasPriceWei: null,
    executionFeeWei: null, executionFeeEth: null, retryable: state === 'lookup_failed',
  };
}

// ===================================================================
// 11. Result rendering
// ===================================================================

function renderStatus(state, label, text, network) {
  statusBox.className = `status tone-${TONE[state] ?? 'neutral'}`;
  statusIcon.replaceChildren();
  if (state === 'loading') {
    statusIcon.append(element('span', 'spinner is-visible'));
  } else {
    statusIcon.append(icon(STATE_ICON[state] ?? 'question'));
  }
  badge.textContent = label;
  statusCode.textContent = STATES.includes(state) ? state : '';
  message.textContent = text;
  statusNetwork.hidden = !network;
  statusNetwork.textContent = network ? `${network.name} · ${network.chainId}` : '';
}

const STEP_ICON = { done: 'check', failed: 'cross', unknown: 'question' };

function renderStepper(result) {
  const plan = stepPlan(result);
  steps.hidden = !plan;
  if (!plan) return;
  steps.querySelectorAll('li').forEach((item, index) => {
    const [status, note] = plan[index];
    item.className = `step is-${status}`;
    const dot = item.querySelector('.step-dot');
    dot.replaceChildren();
    if (STEP_ICON[status]) dot.append(icon(STEP_ICON[status]));
    item.querySelector('.step-note').textContent = note;
    if (status === 'current') item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
}

function hasExactFee(result) {
  return (result.state === 'confirmed_success' || result.state === 'confirmed_failure')
    && result.executionFeeEth !== null && result.executionFeeWei !== null
    && result.gasUsed !== null && result.effectiveGasPriceWei !== null
    && BigInt(result.gasUsed) * BigInt(result.effectiveGasPriceWei) === BigInt(result.executionFeeWei);
}

function renderFee(result) {
  const show = hasExactFee(result);
  feeBox.hidden = !show;
  if (!show) return;
  feeEth.textContent = result.executionFeeEth;
  scrambleText(feeEth, result.executionFeeEth); // visual only: always ends on the exact string
  feeFormula.textContent =
    `${groupDigits(result.gasUsed)} gas × ${formatUnits(result.effectiveGasPriceWei, 9)} gwei` +
    ` = ${groupDigits(result.executionFeeWei)} wei`;
  feeNote.hidden = result.state !== 'confirmed_failure';
}

function addDetail(label, value, { mono = false, copyValue = null, title = null } = {}) {
  if (value === null || value === undefined) return;
  const description = document.createElement('dd');
  const text = element('span', mono ? 'mono' : '', value);
  if (title) text.title = title;
  description.append(text);
  if (copyValue) description.append(copyButton(copyValue, label));
  details.append(element('dt', '', label), description);
}

function renderMetadata(result) {
  details.replaceChildren();
  if (result.network) {
    addDetail('Network', result.network.name);
    addDetail('Chain ID', String(result.network.chainId), { mono: true });
  }
  if (result.hash) {
    addDetail('Transaction hash', shortHash(result.hash), {
      mono: true, copyValue: result.hash, title: result.hash,
    });
  }
  if (result.blockNumber) addDetail('Block', `#${groupDigits(result.blockNumber)}`, { mono: true });
  if (result.gasUsed) addDetail('Gas used', groupDigits(result.gasUsed), { mono: true });
  if (result.effectiveGasPriceWei) {
    addDetail('Effective gas price',
      `${formatUnits(result.effectiveGasPriceWei, 9)} gwei (${groupDigits(result.effectiveGasPriceWei)} wei)`,
      { mono: true });
  }
  if (hasExactFee(result)) {
    addDetail('Execution fee', `${groupDigits(result.executionFeeWei)} wei`, { mono: true });
  }
}

function renderActions(result, { local }) {
  const action = ACTION[result.state];
  const canRepeat = Boolean(action) && app.lastRequest !== null;
  retryButton.hidden = !canRepeat;
  retryButton.textContent = action ?? 'Retry';
  fixInputButton.hidden = result.state !== 'invalid_input';
  shareButton.hidden = local || app.lastRequest === null;
  nextStep.hidden = false;
  nextText.textContent = NEXT_STEP[result.state];
  autoRefreshRow.hidden = !(result.state === 'pending' && canRepeat);
}

function renderRaw(body) {
  raw.hidden = body === null || body === undefined;
  rawJson.textContent = raw.hidden ? '' : JSON.stringify(body, null, 2);
}

function renderResult(result, { local = false, body = null, elapsedMs = null } = {}) {
  emptyState.hidden = true;
  resultSection.hidden = false;
  resultSection.setAttribute('aria-busy', 'false');
  resultSection.classList.remove('is-fresh');
  void resultSection.offsetWidth; // restart the reveal animation
  resultSection.classList.add('is-fresh');
  skeleton.hidden = true;
  app.lastState = result.state;

  renderStatus(result.state, result.label, result.message, result.network);
  renderStepper(result);
  renderFee(result);
  renderMetadata(result);
  renderActions(result, { local });
  renderRaw(body);

  checkedAt.textContent = local
    ? 'Checked in the browser · nothing sent'
    : `Checked at ${new Date().toLocaleTimeString()}${elapsedMs === null ? '' : ` · ${elapsedMs} ms`}`;
  announce(`${result.label}. ${result.message}`);
  scheduleAutoRefresh();
}

function renderLoading() {
  // The previous result is cleared so an old answer is never shown as current.
  emptyState.hidden = true;
  resultSection.hidden = false;
  resultSection.setAttribute('aria-busy', 'true');
  renderStatus('loading', 'Checking…', app.mockState
    ? 'Loading the sample response.'
    : 'Asking the node about this transaction.', null);
  steps.hidden = true;
  feeBox.hidden = true;
  skeleton.hidden = false;
  details.replaceChildren();
  nextStep.hidden = true;
  autoRefreshRow.hidden = true;
  raw.hidden = true;
  checkedAt.textContent = '';
  retryButton.hidden = true;
  fixInputButton.hidden = true;
  shareButton.hidden = true;
  announce('Checking the transaction…');
}

function setBusy(busy) {
  inspectButton.disabled = busy;
  retryButton.disabled = busy;
  inspectButton.classList.toggle('is-busy', busy);
  inspectButton.querySelector('.button-label').textContent = busy ? 'Inspecting…' : 'Inspect transaction';
}

// ===================================================================
// 12. Pending auto-refresh (opt-in, stops on any other state)
// ===================================================================

function cancelAutoRefresh() {
  clearInterval(app.autoTimer);
  app.autoTimer = null;
  autoCountdown.textContent = '';
  autoBar.classList.remove('is-counting');
}

function scheduleAutoRefresh() {
  cancelAutoRefresh();
  if (!autoRefresh.checked || app.lastState !== 'pending' || !app.lastRequest) return;
  let remaining = AUTO_REFRESH_SECONDS;
  autoCountdown.textContent = `· next check in ${remaining} s`;
  autoBar.style.setProperty('--auto-seconds', `${AUTO_REFRESH_SECONDS}s`);
  void autoBar.offsetWidth; // restart the countdown bar
  autoBar.classList.add('is-counting');
  app.autoTimer = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) {
      autoCountdown.textContent = `· next check in ${remaining} s`;
      return;
    }
    cancelAutoRefresh();
    inspectTransaction(app.lastRequest);
  }, 1000);
}

autoRefresh.addEventListener('change', scheduleAutoRefresh);

// ===================================================================
// 13. Recent inspections (this browser only; read back as untrusted data)
// ===================================================================

function readHistory() {
  try {
    const list = JSON.parse(readStorage(HISTORY_KEY) ?? '[]');
    return Array.isArray(list)
      ? list.filter((item) => item && typeof item.network === 'string' && HASH_PATTERN.test(item.hash)
        && STATES.includes(item.state) && Number.isFinite(item.at)).slice(0, HISTORY_MAX)
      : [];
  } catch {
    return [];
  }
}

function saveToHistory(request, state) {
  const list = readHistory().filter((item) => !(item.network === request.network && item.hash === request.hash));
  list.unshift({ network: request.network, hash: request.hash, state, at: Date.now() });
  writeStorage(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)));
  renderHistory();
}

function renderHistory() {
  const list = readHistory();
  historySection.hidden = list.length === 0;
  historyList.replaceChildren(...list.map((item) => {
    const button = element('button', `history-item tone-${TONE[item.state]}`);
    button.type = 'button';
    button.setAttribute('aria-label', `Inspect ${item.hash} again (${LABELS[item.state]})`);
    const text = element('span');
    text.append(
      element('span', 'history-hash', shortHash(item.hash)),
      element('span', 'history-meta', `${LABELS[item.state]} · ${networkById(item.network)?.name ?? item.network}`),
    );
    button.append(element('span', 'tone-dot'), text, element('span', 'history-time', clockTime(item.at)));
    button.addEventListener('click', () => {
      if (networkById(item.network)) networkSelect.value = item.network;
      hashInput.value = item.hash;
      updateCounter();
      form.requestSubmit();
    });
    const entry = document.createElement('li');
    entry.append(button);
    return entry;
  }));
}

historyClear.addEventListener('click', () => {
  writeStorage(HISTORY_KEY, null);
  renderHistory();
  showToast('History cleared.');
  hashInput.focus();
});

// ===================================================================
// 14. Feedback: screen-reader announcements, toast, clipboard copy
// ===================================================================

function announce(text) {
  announcer.textContent = '';
  // A separate task so the same text is announced again.
  setTimeout(() => { announcer.textContent = text; }, 50);
}

let toastTimer = null;
function showToast(text) {
  toast.textContent = text;
  toast.classList.remove('is-leaving');
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('is-leaving');
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      toast.classList.remove('is-leaving');
    }, 200);
  }, 2200);
}

function copyButton(value, label) {
  const button = element('button', 'copy', 'Copy');
  button.type = 'button';
  button.setAttribute('aria-label', `Copy full ${label.toLowerCase()}`);
  button.addEventListener('click', () => copyTransactionHash(value, button));
  return button;
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

async function copyTransactionHash(value, button) {
  if (await copyText(value)) {
    button.textContent = 'Copied!';
    button.classList.add('is-copied');
    showToast('Copied!');
  } else {
    button.textContent = 'Copy failed';
    showToast('Copy was blocked by the browser: select the value and copy it manually.');
  }
  setTimeout(() => {
    button.textContent = 'Copy';
    button.classList.remove('is-copied');
  }, 1600);
}

// A link that re-runs this inspection (network + hash only, never a result).
shareButton.addEventListener('click', async () => {
  if (!app.lastRequest) return;
  const url = new URL('/inspector', location.origin);
  if (app.mockState) url.searchParams.set('mock', app.mockState);
  url.searchParams.set('network', app.lastRequest.network);
  url.searchParams.set('hash', app.lastRequest.hash);
  showToast(await copyText(url.href) ? 'Link copied.' : 'Copy was blocked by the browser.');
});

// ===================================================================
// 15. Inspection workflow (submit, Refresh, Retry, history all go through here)
// ===================================================================

async function inspectTransaction(request) {
  cancelAutoRefresh();
  app.controller?.abort(); // a newer request replaces the older one
  const controller = new AbortController();
  const id = ++app.requestId;
  app.controller = controller;
  app.lastRequest = request;
  const timer = setTimeout(() => controller.abort('timeout'), REQUEST_TIMEOUT_MS);
  const started = performance.now();

  setBusy(true);
  renderLoading();
  let outcome;
  try {
    outcome = await fetchInspection(request, controller.signal);
  } catch (error) {
    if (id !== app.requestId) return; // replaced by a newer inspection
    const text = error instanceof LookupError ? error.message
      : controller.signal.aborted ? 'The inspector took too long to answer. Retry in a moment.'
        : 'The inspector API could not be reached. Check that the server is running, then retry.';
    outcome = {
      result: emptyResult('lookup_failed', text, networkById(request.network), request.hash),
      body: error instanceof LookupError ? error.body : null,
    };
  } finally {
    clearTimeout(timer);
  }
  if (id !== app.requestId) return; // an out-of-date answer never overwrites a newer one
  app.controller = null;
  setBusy(false);
  renderResult(outcome.result, { body: outcome.body, elapsedMs: Math.round(performance.now() - started) });
  if (!app.mockState && outcome.result.state !== 'invalid_input') saveToHistory(request, outcome.result.state);
}

function rejectInput(problem) {
  cancelAutoRefresh();
  app.controller?.abort();
  app.requestId += 1;
  app.lastRequest = null;
  setBusy(false);
  showFieldError(problem);
  renderResult(emptyResult('invalid_input', problem, networkById(networkSelect.value), null), { local: true });
  hashInput.focus();
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (inspectButton.disabled) return; // no duplicate submission while one is running
  const check = validateHash(hashInput.value.trim());
  if (!check.ok) {
    rejectInput(check.problem); // no request is sent for an invalid hash
    return;
  }
  if (!networkSelect.value) {
    showToast('No network is available. Is the server running?');
    return;
  }
  clearFieldError();
  hashInput.value = check.hash;
  updateCounter();
  inspectTransaction({ network: networkSelect.value, hash: check.hash });
});

// Refresh (pending) and Retry (receipt unavailable, lookup failed): same network, same hash.
retryButton.addEventListener('click', () => {
  if (app.lastRequest) inspectTransaction(app.lastRequest);
});

fixInputButton.addEventListener('click', () => {
  hashInput.focus();
  hashInput.select();
});

// ===================================================================
// 16. Motion (decorative only; nothing here changes data or behaviour)
// - Off when the user prefers reduced motion: content is then shown as is.
// - CSP-safe: only CSS custom properties are set through the CSSOM.
// ===================================================================

const canAnimate = () => !reducedMotion.matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

// Restart a one-shot CSS animation class (shake, pop…).
function replayAnimation(node, className) {
  if (!node || !canAnimate()) return;
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
  node.addEventListener('animationend', () => node.classList.remove(className), { once: true });
}

// Digits resolve from left to right into the final text. The final text is
// always written last, unchanged, with textContent.
const scrambles = new WeakMap();
function scrambleText(node, finalText, duration = 750) {
  cancelAnimationFrame(scrambles.get(node));
  node.textContent = finalText;
  if (!canAnimate()) return;
  const start = performance.now();
  node.classList.add('is-scrambling');
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    if (progress >= 1) {
      node.textContent = finalText;
      node.classList.remove('is-scrambling');
      return;
    }
    const settled = Math.floor(progress * finalText.length);
    let text = '';
    for (let i = 0; i < finalText.length; i += 1) {
      const char = finalText[i];
      text += i < settled || !/\d/.test(char) ? char : String(Math.floor(Math.random() * 10));
    }
    node.textContent = text;
    scrambles.set(node, requestAnimationFrame(frame));
  };
  scrambles.set(node, requestAnimationFrame(frame));
}

function countUp(node) {
  const target = Number(node.dataset.count);
  if (!Number.isInteger(target) || target <= 0 || !canAnimate()) return;
  const start = performance.now();
  const duration = 1100;
  const frame = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - progress) ** 3;
    node.textContent = String(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(frame);
  };
  node.textContent = '0';
  requestAnimationFrame(frame);
}

// Scroll progress bar + nav shadow.
function initScrollEffects() {
  const nav = $('#nav');
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    root.style.setProperty('--scroll', String(max > 0 ? Math.min(1, scrollY / max) : 0));
    nav.classList.toggle('is-scrolled', scrollY > 8);
  };
  addEventListener('scroll', () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
}

// Sections fade in when they reach the viewport. Without JS (or with reduced
// motion) everything is visible: the hidden state needs .motion-ready.
function revealed(node) {
  node.classList.add('is-visible');
  node.querySelectorAll('.count[data-count]').forEach(countUp);
  node.querySelectorAll('.scramble[data-final]').forEach((n) => scrambleText(n, n.dataset.final, 1100));
  setTimeout(() => {
    const groups = [node, ...node.querySelectorAll('.reveal-stagger')];
    for (const group of groups) if (group.classList.contains('reveal-stagger')) group.classList.add('is-settled');
  }, 1400);
}

function initReveal() {
  document.querySelectorAll('.reveal-stagger').forEach((group) => {
    [...group.children].forEach((child, index) => child.style.setProperty('--i', String(index)));
  });
  const nodes = [...document.querySelectorAll('.reveal')];
  root.classList.add('motion-ready');
  if (!canAnimate() || !('IntersectionObserver' in window)) {
    nodes.forEach((node) => node.classList.add('is-visible', 'is-settled'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      revealed(entry.target);
    }
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
  nodes.forEach((node) => observer.observe(node));
}

// Cards follow the pointer: a soft spotlight, and a slight 3D tilt on .tilt.
function initPointerEffects() {
  if (!finePointer.matches) return;
  let pending = null;
  document.addEventListener('pointermove', (event) => {
    const scheduled = pending !== null;
    pending = event; // only the latest position matters
    if (scheduled) return;
    requestAnimationFrame(() => {
      const { clientX, clientY, target } = pending;
      pending = null;
      if (!(target instanceof Element)) return;
      const card = target.closest('.spotlight');
      if (card) {
        const box = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${clientX - box.left}px`);
        card.style.setProperty('--my', `${clientY - box.top}px`);
      }
      const tilt = canAnimate() ? target.closest('.tilt') : null;
      if (tilt) {
        const box = tilt.getBoundingClientRect();
        const px = (clientX - box.left) / box.width - 0.5;
        const py = (clientY - box.top) / box.height - 0.5;
        tilt.classList.add('is-tilting');
        tilt.style.setProperty('--ry', `${(px * 7).toFixed(2)}deg`);
        tilt.style.setProperty('--rx', `${(-py * 7).toFixed(2)}deg`);
      }
    });
  }, { passive: true });
  document.querySelectorAll('.tilt').forEach((tilt) => {
    tilt.addEventListener('pointerleave', () => {
      tilt.classList.remove('is-tilting');
      tilt.style.setProperty('--rx', '0deg');
      tilt.style.setProperty('--ry', '0deg');
    });
  });
}

// Runs a callback only while an element is on screen and the tab is visible.
function whileVisible(node, onChange) {
  let onScreen = false;
  const notify = () => onChange(onScreen && !document.hidden);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    notify();
  }).observe(node);
  document.addEventListener('visibilitychange', notify);
}

// Hero background: drifting nodes linked like a peer-to-peer network, with
// small packets travelling along the links.
function initHeroCanvas() {
  const canvas = $('#hero-canvas');
  const hero = $('#hero');
  if (!canvas || !hero || !canAnimate() || !('IntersectionObserver' in window)) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const LINK = 140;
  let width = 0;
  let height = 0;
  let nodes = [];
  let packets = [];
  let colors = {};
  let pointer = null;
  let running = false;
  let frameCount = 0;

  const readColors = () => {
    const css = getComputedStyle(root);
    colors = {
      node: css.getPropertyValue('--accent').trim(),
      link: css.getPropertyValue('--accent').trim(),
      packet: css.getPropertyValue('--accent-2').trim(),
    };
  };

  // Mobile browsers fire "resize" when the address bar shows or hides: the
  // network is only rebuilt when the width changes, otherwise nodes are kept.
  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const widthChanged = hero.clientWidth !== width;
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!widthChanged) {
      for (const n of nodes) n.y = Math.min(n.y, height);
      return;
    }
    const count = Math.max(16, Math.min(56, Math.round((width * height) / 18000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: 1.2 + Math.random() * 1.8,
    }));
    packets = [];
  };

  const draw = () => {
    if (!running) return;
    frameCount += 1;
    if (frameCount % 60 === 1) readColors(); // follows theme changes
    ctx.clearRect(0, 0, width, height);

    for (const n of nodes) {
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < 0 || n.x > width) n.vx *= -1;
      if (n.y < 0 || n.y > height) n.vy *= -1;
    }

    ctx.strokeStyle = colors.link;
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > LINK) continue;
        ctx.globalAlpha = (1 - d / LINK) * 0.22;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (packets.length < 8 && Math.random() < 0.0006) packets.push({ a, b, t: 0 });
      }
      if (pointer) {
        const a = nodes[i];
        const d = Math.hypot(a.x - pointer.x, a.y - pointer.y);
        if (d < LINK * 1.3) {
          ctx.globalAlpha = (1 - d / (LINK * 1.3)) * 0.45;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = colors.node;
    for (const n of nodes) {
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = colors.packet;
    packets = packets.filter((p) => (p.t += 0.012) < 1);
    for (const p of packets) {
      const x = p.a.x + (p.b.x - p.a.x) * p.t;
      const y = p.a.y + (p.b.y - p.a.y) * p.t;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(draw);
  };

  hero.addEventListener('pointermove', (event) => {
    const box = hero.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer = null; });
  let resizeTimer = null;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  }, { passive: true });

  readColors();
  resize();
  whileVisible(hero, (visible) => {
    if (visible === running) return;
    running = visible;
    if (running) requestAnimationFrame(draw);
  });
}

// Journey card: an illustrative hash is typed, then each check lights up in order.
function initJourneyDemo() {
  const list = $('#journey-list');
  const hashNode = $('#journey-hash');
  const card = list?.closest('.journey');
  if (!list || !hashNode || !card) return;
  const items = [...list.querySelectorAll('.journey-step')];
  const SAMPLE = `0x${'2'.repeat(64)}`;
  const display = (text) => (text.length > 30 ? `${text.slice(0, 8)}…${text.slice(-20)}` : text);

  if (!canAnimate() || !('IntersectionObserver' in window)) {
    hashNode.textContent = display(SAMPLE);
    return;
  }

  let timers = [];
  let active = false;
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const stop = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const randomHash = () => `0x${Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')}`;

  const setStep = (index) => {
    items.forEach((item, i) => {
      item.classList.toggle('is-active', i === index);
      item.classList.toggle('is-done', i < index);
    });
    list.style.setProperty('--journey', String(Math.max(0, index) / (items.length - 1)));
  };

  const cycle = () => {
    stop();
    list.classList.add('is-running');
    setStep(-1);
    const hash = randomHash();
    let typed = 2;
    hashNode.textContent = '0x';
    const type = () => {
      typed = Math.min(hash.length, typed + 3);
      hashNode.textContent = display(hash.slice(0, typed));
      if (typed < hash.length) later(type, 40);
      else items.forEach((_, i) => later(() => setStep(i), 350 + i * 900));
    };
    later(type, 500);
    later(cycle, 500 + 22 * 40 + 350 + items.length * 900 + 2600);
  };

  whileVisible(card, (visible) => {
    if (visible === active) return;
    active = visible;
    if (active) cycle();
    else stop();
  });
}

function initMotion(view) {
  initScrollEffects();
  initReveal();
  initPointerEffects();
  if (view === 'home') {
    initHeroCanvas();
    initJourneyDemo();
  }
}

// ===================================================================
// 17. Start-up
// ===================================================================

function readUrlOptions() {
  const params = new URLSearchParams(location.search);
  const mock = params.get('mock');
  return {
    mockState: STATES.includes(mock) ? mock : null,
    network: params.get('network'),
    hash: params.get('hash'),
  };
}

async function start() {
  setTheme(readStoredTheme());
  const view = currentView();
  showView(view);
  updateCounter();
  initMotion(view);
  if (view !== 'inspector') return;

  const options = readUrlOptions();
  app.mockState = options.mockState;
  if (app.mockState) {
    mockBanner.hidden = false;
    mockText.textContent =
      `Mock mode: every inspection returns the sample file mocks/${app.mockState}.json. ` +
      'This is not live blockchain data, and it is not saved in your history.';
  }

  await loadNetworks();
  renderHistory();
  if (options.network && networkById(options.network)) networkSelect.value = options.network;
  // /inspector?hash=0x… pre-fills the field and runs the inspection once.
  if (options.hash) {
    hashInput.value = options.hash.trim();
    updateCounter();
    form.requestSubmit();
  }
}

start();
