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
  view: null,             // 'home' or 'inspector', the view on screen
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
  app.view = view;
  viewHome.hidden = view !== 'home';
  viewInspector.hidden = view !== 'inspector';
  document.title = view === 'inspector'
    ? 'Transaction Inspector · DeFi Transaction Inspector'
    : 'DeFi Transaction Inspector';
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  moveNavIndicator();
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
  if (!local) celebrate(result.state);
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
  hashInput.closest('.input-wrap').classList.toggle('is-scanning', busy);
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
// - CSP-safe: only CSS custom properties / CSSOM styles are set from JS.
// ===================================================================

const canAnimate = () => !reducedMotion.matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const wideScreen = window.matchMedia('(min-width: 1024px)');

// Restart a one-shot CSS animation class (shake, pop, glitch…).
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
function scrambleText(node, finalText, duration = 750, alphabet = '0123456789', keep = /[^\d]/) {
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
      text += i < settled || keep.test(char) ? char : alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    node.textContent = text;
    scrambles.set(node, requestAnimationFrame(frame));
  };
  scrambles.set(node, requestAnimationFrame(frame));
}

// Runs a callback only while an element is on screen and the tab is visible.
function whileVisible(node, onChange) {
  if (!('IntersectionObserver' in window)) {
    onChange(true);
    return;
  }
  let onScreen = false;
  const notify = () => onChange(onScreen && !document.hidden);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    notify();
  }).observe(node);
  document.addEventListener('visibilitychange', notify);
}

// ---------- page changes: "/" <-> "/inspector" without reloading ----------

const VIEW_PATHS = { '/': 'home', '/inspector': 'inspector' };

function moveNavIndicator() {
  const indicator = $('.nav-indicator');
  const current = indicator?.parentElement.querySelector('[aria-current="page"]');
  if (!indicator) return;
  if (!current) {
    indicator.style.setProperty('--nav-o', '0');
    return;
  }
  indicator.style.setProperty('--nav-x', `${current.offsetLeft}px`);
  indicator.style.setProperty('--nav-w', `${current.offsetWidth}px`);
  indicator.style.setProperty('--nav-o', '1');
  // no slide on the very first placement
  if (!indicator.classList.contains('is-ready')) requestAnimationFrame(() => indicator.classList.add('is-ready'));
}

// Links handled in the page: same origin, one of the two views, and no query
// string on either side (mock mode and pre-filled links keep a full page load).
function inPageTarget(link, event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return null;
  const url = new URL(link.href, location.href);
  if (url.origin !== location.origin || !(url.pathname in VIEW_PATHS)) return null;
  if (url.search || location.search) return null;
  if (VIEW_PATHS[url.pathname] === app.view) return null; // same view: native anchor scrolling
  return url;
}

function scrollForUrl(url) {
  const target = url.hash ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
  if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' });
  else window.scrollTo({ top: 0, behavior: 'instant' });
}

async function navigate(url, { push, source = null }) {
  const view = VIEW_PATHS[url.pathname];
  if (!view || view === app.view) return;
  if (push) history.pushState(null, '', url.pathname + url.hash);
  const swap = () => {
    showView(view);
    scrollForUrl(url);
    enterView(view);
  };

  if (!canAnimate()) {
    swap();
  } else if (!document.startViewTransition) {
    swap();
    replayAnimation(view === 'home' ? viewHome : viewInspector, 'is-entering');
  } else {
    // Shared element: the clicked call-to-action morphs into the inspector form,
    // and the form morphs back into the hero button on the way home (top of page only).
    const morph = view === 'inspector'
      ? (source?.classList.contains('button-primary') ? source : null)
      : (url.hash ? null : $('.hero .button-primary'));
    morph?.classList.add('vt-entry');
    root.classList.add('nav-transition', view === 'inspector' ? 'nav-forward' : 'nav-back');
    const transition = document.startViewTransition(swap);
    try {
      await transition.finished;
    } finally {
      root.classList.remove('nav-transition', 'nav-forward', 'nav-back');
      morph?.classList.remove('vt-entry');
    }
  }
  const heading = view === 'home' ? $('.hero-title') : $('.page-title');
  heading?.focus({ preventScroll: true }); // keyboard and screen-reader users land on the new page
  announce(document.title);
}

function initRouting() {
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    const url = link ? inPageTarget(link, event) : null;
    if (!url) return;
    event.preventDefault();
    navigate(url, { push: true, source: link });
  });
  window.addEventListener('popstate', () => {
    if (location.search) {
      location.reload();
      return;
    }
    navigate(new URL(location.href), { push: false });
  });
}

// ---------- scroll progress, nav shadow, story progress ----------

const scrollListeners = [];
function initScrollEffects() {
  const nav = $('#nav');
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    root.style.setProperty('--scroll', String(max > 0 ? Math.min(1, scrollY / max) : 0));
    nav.classList.toggle('is-scrolled', scrollY > 8);
    for (const listener of scrollListeners) listener();
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => {
    queue();
    moveNavIndicator();
  }, { passive: true });
  update();
}

// ---------- scroll reveal ----------

function revealed(node) {
  node.classList.add('is-visible');
  node.querySelectorAll('.odo-strip').forEach((strip) => strip.style.setProperty('--d', strip.dataset.target));
  setTimeout(() => {
    for (const group of [node, ...node.querySelectorAll('.reveal-stagger')]) {
      if (group.classList.contains('reveal-stagger')) group.classList.add('is-settled');
    }
  }, 1500);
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

// ---------- odometer: each digit rolls on its own strip ----------

function initOdometers() {
  if (!canAnimate()) return;
  document.querySelectorAll('.count[data-count]').forEach((node) => {
    const value = node.dataset.count;
    if (!/^\d+$/.test(value)) return;
    const odometer = element('span', 'odometer');
    odometer.setAttribute('aria-hidden', 'true');
    [...value].forEach((digit, column) => {
      const strip = element('span', 'odo-strip');
      for (let i = 0; i < 20; i += 1) strip.append(element('span', '', String(i % 10)));
      strip.style.setProperty('--c', String(column));
      strip.dataset.target = String(10 + Number(digit)); // always at least one full turn
      const col = element('span', 'odo-col');
      col.append(strip);
      odometer.append(col);
    });
    node.replaceChildren(odometer, element('span', 'sr-only', value));
  });
}

// ---------- pointer effects: spotlight, tilt, magnetic buttons, hero glow ----------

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
      if (!canAnimate()) return;
      const tilt = target.closest('.tilt');
      if (tilt) {
        const box = tilt.getBoundingClientRect();
        tilt.classList.add('is-tilting');
        tilt.style.setProperty('--ry', `${(((clientX - box.left) / box.width - 0.5) * 7).toFixed(2)}deg`);
        tilt.style.setProperty('--rx', `${(-((clientY - box.top) / box.height - 0.5) * 7).toFixed(2)}deg`);
      }
      const magnet = target.closest('.magnetic');
      if (magnet) {
        const box = magnet.getBoundingClientRect();
        magnet.classList.add('is-pulled');
        magnet.style.setProperty('--mgx', `${((clientX - box.left - box.width / 2) * 0.2).toFixed(1)}px`);
        magnet.style.setProperty('--mgy', `${((clientY - box.top - box.height / 2) * 0.3).toFixed(1)}px`);
      }
      const hero = target.closest('.hero');
      if (hero) {
        const box = hero.getBoundingClientRect();
        const glow = hero.querySelector('.hero-glow');
        glow.style.setProperty('--gx', `${(((clientX - box.left) / box.width) * 100).toFixed(1)}%`);
        glow.style.setProperty('--gy', `${(((clientY - box.top) / box.height) * 100).toFixed(1)}%`);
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
  document.querySelectorAll('.magnetic').forEach((magnet) => {
    magnet.addEventListener('pointerleave', () => {
      magnet.classList.remove('is-pulled');
      magnet.style.setProperty('--mgx', '0px');
      magnet.style.setProperty('--mgy', '0px');
    });
  });
}

// ---------- hero headline: words rise, "Clearly." decodes from hex ----------

function splitHeadline() {
  const title = $('.hero-title');
  if (!title || !canAnimate() || title.classList.contains('is-split')) return;
  title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
  let index = 0;
  const word = (text) => {
    const outer = element('span', 'word');
    outer.setAttribute('aria-hidden', 'true');
    const inner = element('span', 'word-inner', text);
    inner.style.setProperty('--i', String(index));
    index += 1;
    outer.append(inner);
    return outer;
  };
  const source = title.querySelector('[data-split]');
  const words = source.textContent.trim().split(/\s+/);
  source.replaceChildren(...words.flatMap((text, i) => (i ? [document.createTextNode(' '), word(text)] : [word(text)])));
  const accent = title.querySelector('[data-decode]');
  const finalText = accent.textContent;
  const accentWord = word(finalText);
  accent.replaceChildren(accentWord);
  title.classList.add('is-split');
  setTimeout(() => scrambleText(accentWord.firstChild, finalText, 900, '0123456789abcdef', /[^A-Za-z]/), 120 + (index - 1) * 70);
}

// ---------- hero scene: an isometric chain of blocks being produced ----------
// Simulated and labelled as such: pending transactions float in a "mempool",
// fly into the forming block, the block seals and the chain advances.

function initChainScene() {
  const canvas = $('#chain-canvas');
  const scene = canvas?.closest('.chain-scene');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const hudBlock = $('#hud-block');

  const SPACING = 1.8;           // distance between blocks, in block sizes
  const TX_PER_BLOCK = 8;
  const VISIBLE = 6;
  const COS = Math.cos(Math.PI / 6);
  const SIN = Math.sin(Math.PI / 6);

  let width = 0;
  let height = 0;
  let unit = 30;
  let origin = { x: 0, y: 0 };
  let colors = {};
  let running = false;
  let frameCount = 0;
  let last = performance.now();
  let number = 18_402_117;
  let offset = 0;                 // eases back to 0 after each seal: the chain slides
  let offsetFrom = 0;
  let offsetStart = 0;
  let pickTimer = 0;
  let pointer = null;
  let parallax = { x: 0, y: 0 };

  const blocks = [];              // [0] is the forming block, then sealed, newest first
  const txs = [];

  const readColors = () => {
    const css = getComputedStyle(root);
    colors = {
      a: css.getPropertyValue('--accent').trim(),
      b: css.getPropertyValue('--accent-2').trim(),
      c: css.getPropertyValue('--accent-3').trim(),
      text: css.getPropertyValue('--on-accent').trim(),
      dark: effectiveTheme() === 'dark',
    };
  };

  // world (x along the chain, y depth, z up) -> screen
  const project = (x, y, z, depth = 1) => ({
    x: origin.x + (x + y) * COS * unit + parallax.x * depth,
    y: origin.y + (y - x) * SIN * unit - z * unit + parallax.y * depth,
  });

  const newTx = (fade = true) => ({
    x: -0.7 + Math.random() * 2.6,
    y: -1.0 + Math.random() * 2.6,
    z: 1.9 + Math.random() * 1.3,
    phase: Math.random() * Math.PI * 2,
    born: fade ? performance.now() : 0,
    flight: null,
  });

  const newBlock = () => ({ fill: 0, sealedAt: 0, bornAt: performance.now(), lift: 0, n: number + 1 });

  const resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = scene.clientWidth;
    height = scene.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    unit = Math.max(22, Math.min(width, height * 1.2) / 8.6);
    origin = { x: width * 0.6, y: height * 0.5 };
  };

  const reset = () => {
    blocks.length = 0;
    blocks.push(newBlock());
    for (let i = 1; i <= VISIBLE; i += 1) blocks.push({ fill: 1, sealedAt: 1, bornAt: 0, lift: 0, n: number - i + 1 });
    txs.length = 0;
    for (let i = 0; i < 22; i += 1) txs.push(newTx(false));
    hudBlock.textContent = `#${number.toLocaleString('en-US')}`;
  };

  const face = (points, fill, alpha) => {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const shade = (points, tint, alpha) => face(points, tint, alpha);

  // One cube: top, front (+y) and left (-x) faces are the visible ones.
  const cube = (x, z, size, { alpha = 1, fillLevel = 1, wire = false, flash = 0, hover = 0 }) => {
    const s = size;
    const o = (1 - s) / 2;
    const P = (dx, dy, dz) => project(x + o + dx * s, o + dy * s, z + dz * s);
    const top = [P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)];
    const front = [P(0, 1, 0), P(1, 1, 0), P(1, 1, 1), P(0, 1, 1)];
    const left = [P(0, 0, 0), P(0, 1, 0), P(0, 1, 1), P(0, 0, 1)];

    if (wire) {
      // forming block: glass shell + the transactions it already holds
      face(top, colors.b, 0.08 * alpha);
      face(front, colors.a, 0.06 * alpha);
      face(left, colors.a, 0.1 * alpha);
      if (fillLevel > 0) {
        const L = (dx, dy, dz) => project(x + o + dx * s, o + dy * s, z + dz * s * fillLevel);
        const lt = [L(0, 0, 1), L(1, 0, 1), L(1, 1, 1), L(0, 1, 1)];
        const lf = [L(0, 1, 0), L(1, 1, 0), L(1, 1, 1), L(0, 1, 1)];
        const ll = [L(0, 0, 0), L(0, 1, 0), L(0, 1, 1), L(0, 0, 1)];
        face(lf, colors.a, 0.55 * alpha);
        shade(lf, '#000', 0.12 * alpha);
        face(ll, colors.a, 0.55 * alpha);
        shade(ll, '#000', 0.28 * alpha);
        face(lt, colors.b, 0.6 * alpha);
      }
      ctx.globalAlpha = 0.9 * alpha;
      ctx.strokeStyle = colors.b;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -frameCount * 0.3;
      for (const f of [top, front, left]) {
        ctx.beginPath();
        f.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.closePath();
        ctx.stroke();
      }
      ctx.setLineDash([]);
      return;
    }

    face(front, colors.a, alpha);
    shade(front, '#000', 0.14 * alpha);
    face(left, colors.a, alpha);
    shade(left, '#000', 0.32 * alpha);
    face(top, colors.a, alpha);
    shade(top, colors.c, 0.35 * alpha);
    shade(top, '#fff', (0.16 + hover * 0.25) * alpha);
    if (flash > 0) {
      for (const f of [top, front, left]) shade(f, '#fff', flash * 0.7 * alpha);
    }
    // crisp edges
    ctx.globalAlpha = 0.35 * alpha;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    for (const f of [top, front, left]) {
      ctx.beginPath();
      f.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
    }
  };

  // block number written on the top face, in the plane of the face
  const label = (x, z, size, text, alpha) => {
    const o = (1 - size) / 2;
    const p = project(x + o + size * 0.5, o + size * 0.5, z + size);
    const ratio = canvas.width / width;
    const k = unit / 100;
    ctx.save();
    ctx.setTransform(ratio * COS * k, -ratio * SIN * k, ratio * COS * k, ratio * SIN * k, ratio * p.x, ratio * p.y);
    ctx.globalAlpha = 0.9 * alpha;
    ctx.fillStyle = '#fff';
    ctx.font = '700 21px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  const link = (x1, x2, alpha) => {
    const a = project(x1, 0.5, 0.5);
    const b = project(x2, 0.5, 0.5);
    ctx.globalAlpha = 0.5 * alpha;
    ctx.strokeStyle = colors.b;
    ctx.lineWidth = Math.max(2, unit * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  const seal = (now) => {
    const forming = blocks[0];
    forming.sealedAt = now;
    number += 1;
    forming.n = number;
    hudBlock.textContent = `#${number.toLocaleString('en-US')}`;
    replayAnimation(hudBlock, 'is-bump');
    blocks.unshift(newBlock());
    if (blocks.length > VISIBLE + 2) blocks.pop();
    offset = SPACING;
    offsetFrom = SPACING;
    offsetStart = now;
  };

  const ease = (t) => 1 - (1 - t) ** 3;

  const draw = (now) => {
    const dt = Math.min(64, now - last);
    last = now;
    frameCount += 1;
    if (frameCount % 90 === 1) readColors();
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // smooth parallax towards the pointer
    const target = pointer ? { x: (pointer.x / width - 0.5) * -18, y: (pointer.y / height - 0.5) * -12 } : { x: 0, y: 0 };
    parallax.x += (target.x - parallax.x) * 0.06;
    parallax.y += (target.y - parallax.y) * 0.06;

    // chain slide after a seal
    if (offset > 0) {
      const t = Math.min(1, (now - offsetStart) / 1100);
      offset = offsetFrom * (1 - ease(t));
    }

    // pick a transaction and send it into the forming block
    pickTimer += dt;
    const forming = blocks[0];
    const inFlight = txs.filter((t) => t.flight).length;
    if (pickTimer > 420 && offset < 0.4 && forming.fill * TX_PER_BLOCK + inFlight < TX_PER_BLOCK) {
      pickTimer = 0;
      const candidates = txs.filter((t) => !t.flight && now - t.born > 600);
      const tx = candidates[Math.floor(Math.random() * candidates.length)];
      if (tx) tx.flight = { start: now, from: { x: tx.x, y: tx.y, z: tx.z + Math.sin(tx.phase) * 0.15 } };
    }

    // hover: the block under the pointer lifts a little
    const hovered = pointer ? blocks.findIndex((b, i) => {
      const x = -i * SPACING + offset;
      const p = project(x + 0.5, 0.5, 1);
      return Math.hypot(p.x - pointer.x, p.y - pointer.y) < unit * 0.75;
    }) : -1;

    // far (large x) to near (small x)
    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];
      const x = -i * SPACING + offset;
      const fadeOut = Math.max(0, Math.min(1, (VISIBLE - i + offset / SPACING) / 1.2));
      b.lift += ((i === hovered && i > 0 ? 0.18 : 0) - b.lift) * 0.15;
      const z = b.lift;
      if (i + 1 < blocks.length) link(x - SPACING + 0.5, x + 0.5, fadeOut);
      if (i === 0) {
        const grow = Math.min(1, (now - b.bornAt) / 700);
        cube(x, z, 0.4 + 0.6 * ease(grow), { alpha: grow, fillLevel: b.fill, wire: true });
      } else {
        const flash = b.sealedAt > 1 ? Math.max(0, 1 - (now - b.sealedAt) / 600) : 0;
        cube(x, z, 1, { alpha: fadeOut, flash, hover: b.lift / 0.18 });
        label(x, z, 1, `#${String(b.n).slice(-4)}`, fadeOut);
      }
    }

    // mempool + transactions in flight (drawn last, they float in front)
    const head = { x: offset + 0.5, y: 0.5, z: 0 };
    for (let i = txs.length - 1; i >= 0; i -= 1) {
      const t = txs[i];
      let p;
      let alpha = Math.min(1, t.born ? (now - t.born) / 800 : 1);
      if (t.flight) {
        const k = Math.min(1, (now - t.flight.start) / 750);
        const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
        const destZ = forming.fill + 0.15;
        p = project(
          t.flight.from.x + (head.x - t.flight.from.x) * e,
          t.flight.from.y + (head.y - t.flight.from.y) * e,
          t.flight.from.z + (destZ - t.flight.from.z) * e + Math.sin(k * Math.PI) * 0.6,
          1.4 - e * 0.4,
        );
        if (k >= 1) {
          forming.fill = Math.min(1, forming.fill + 1 / TX_PER_BLOCK);
          txs.splice(i, 1);
          txs.push(newTx());
          if (forming.fill >= 0.999) seal(now);
          continue;
        }
        alpha = 1;
      } else {
        t.phase += dt * 0.0012;
        p = project(t.x + Math.cos(t.phase) * 0.12, t.y, t.z + Math.sin(t.phase) * 0.15, 1.6);
      }
      ctx.globalAlpha = 0.22 * alpha;
      ctx.fillStyle = t.flight ? colors.b : colors.a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.flight ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95 * alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, t.flight ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (running) requestAnimationFrame(draw);
  };

  readColors();
  resize();
  reset();
  if (!canAnimate()) {
    // one still frame: the chain with a half-filled block
    blocks[0].bornAt = -1e6;
    blocks[0].fill = 0.5;
    draw(performance.now());
    return;
  }
  scene.addEventListener('pointermove', (event) => {
    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  }, { passive: true });
  scene.addEventListener('pointerleave', () => { pointer = null; });
  let resizeTimer = null;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  }, { passive: true });
  whileVisible(scene, (visible) => {
    if (visible === running) return;
    running = visible;
    if (running) {
      last = performance.now();
      requestAnimationFrame(draw);
    }
  });
}

// ---------- product preview: tabs that morph the sample card ----------

const SAMPLES = {
  confirmed_success: {
    message: 'Transaction included and executed successfully.',
    hash: '0x2222…2222', block: '3', gasUsed: '21000', priceWei: '2000000000', feeWei: '42000000000000', feeEth: '0.000042',
  },
  confirmed_failure: {
    message: 'Transaction included but execution reverted. The fee was still paid.',
    hash: '0x3333…3333', block: '5', gasUsed: '21070', priceWei: '1875000000', feeWei: '39506250000000', feeEth: '0.00003950625',
  },
  pending: {
    message: 'Transaction known by the node but not yet included in a block.',
    hash: '0x1111…1111', block: null,
  },
};

function initPreviewTabs() {
  const segmented = $('.segmented');
  const card = $('#preview-card');
  if (!segmented || !card) return;
  const tabs = [...segmented.querySelectorAll('[role="tab"]')];
  const thumb = segmented.querySelector('.segmented-thumb');
  const status = $('#preview-status');
  const iconBox = $('#preview-icon');
  const label = $('#preview-label');
  const text = $('#preview-message');
  const fee = $('#preview-fee');
  const feeEthNode = $('#preview-fee-eth');
  const formula = $('#preview-formula');
  const list = $('#preview-details');
  const waiting = element('div', 'preview-pending');
  waiting.append(element('strong', '', 'No fee yet'), element('span', '', 'The fee is known once the transaction is included in a block.'));
  waiting.hidden = true;
  fee.after(waiting);

  const AUTOPLAY_MS = 4500;
  let current = 0;
  let timer = null;
  let visible = false;
  let paused = false;
  let stopped = !canAnimate();

  const placeThumb = () => {
    const tab = tabs[current];
    thumb.style.setProperty('--seg-x', `${tab.offsetLeft}px`);
    thumb.style.setProperty('--seg-w', `${tab.offsetWidth}px`);
  };

  const detail = (term, value) => {
    const dd = document.createElement('dd');
    dd.append(element('span', 'mono', value));
    list.append(element('dt', '', term), dd);
  };

  const render = (state) => {
    const sample = SAMPLES[state];
    status.className = `status tone-${TONE[state]}`;
    iconBox.replaceChildren(icon(STATE_ICON[state]));
    label.textContent = LABELS[state];
    text.textContent = sample.message;
    list.replaceChildren();
    detail('Transaction hash', sample.hash);
    if (sample.block) {
      fee.hidden = false;
      waiting.hidden = true;
      scrambleText(feeEthNode, sample.feeEth, 700);
      formula.textContent = `${groupDigits(sample.gasUsed)} gas × ${formatUnits(sample.priceWei, 9)} gwei = ${groupDigits(sample.feeWei)} wei`;
      detail('Block', `#${sample.block}`);
      detail('Gas used', groupDigits(sample.gasUsed));
      detail('Effective gas price', `${formatUnits(sample.priceWei, 9)} gwei`);
    } else {
      fee.hidden = true;
      waiting.hidden = false;
      detail('Block', 'Not in a block yet');
    }
  };

  const select = (index, { focus = false } = {}) => {
    if (index === current && !focus) return;
    current = (index + tabs.length) % tabs.length;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === current));
      tab.tabIndex = i === current ? 0 : -1;
    });
    card.setAttribute('aria-labelledby', tabs[current].id);
    if (focus) tabs[current].focus();
    placeThumb();
    const from = card.offsetHeight;
    render(tabs[current].dataset.sample);
    if (!canAnimate()) return;
    const to = card.offsetHeight;
    card.animate({ height: [`${from}px`, `${to}px`] }, { duration: 480, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
    replayAnimation(card, 'is-changing');
  };

  const schedule = () => {
    clearTimeout(timer);
    const active = !stopped && visible && !paused;
    segmented.classList.toggle('is-autoplay', active);
    if (!active) return;
    // restart the progress line under the selected tab
    segmented.classList.remove('is-autoplay');
    void segmented.offsetWidth;
    segmented.classList.add('is-autoplay');
    timer = setTimeout(() => {
      select(current + 1);
      schedule();
    }, AUTOPLAY_MS);
  };

  segmented.style.setProperty('--autoplay', `${AUTOPLAY_MS}ms`);
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      stopped = true; // the user took control: no more autoplay
      select(i);
      schedule();
    });
  });
  // WAI-ARIA tabs: arrows move between tabs, Home/End jump to the ends
  segmented.addEventListener('keydown', (event) => {
    const moves = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    stopped = true;
    select(moves[event.key], { focus: true });
    schedule();
  });
  const preview = card.closest('.preview');
  preview.addEventListener('pointerenter', () => { paused = true; schedule(); });
  preview.addEventListener('pointerleave', () => { paused = false; schedule(); });
  preview.addEventListener('focusin', () => { paused = true; schedule(); });
  preview.addEventListener('focusout', () => { paused = false; schedule(); });
  addEventListener('resize', placeThumb, { passive: true });
  placeThumb();
  whileVisible(preview, (isVisible) => {
    visible = isVisible;
    placeThumb();
    schedule();
  });
}

// ---------- "How it works": the inspection card follows the scroll ----------

function initStory() {
  const section = $('#how-it-works');
  const list = $('#story-steps');
  const journey = $('#journey-list');
  const hashNode = $('#journey-hash');
  if (!section || !list || !journey || !hashNode) return;
  const steps = [...list.querySelectorAll('.step-card')];
  const items = [...journey.querySelectorAll('.journey-step')];
  const SAMPLE = `0x${'2'.repeat(64)}`;
  const display = (value) => (value.length > 30 ? `${value.slice(0, 8)}…${value.slice(-20)}` : value);
  const randomHash = () => `0x${Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')}`;

  let typing = null;
  let typedHash = null;
  const typeHash = (hash) => {
    clearTimeout(typing);
    typedHash = hash;
    let typed = 2;
    const step = () => {
      typed = Math.min(hash.length, typed + 3);
      hashNode.textContent = display(hash.slice(0, typed));
      if (typed < hash.length) typing = setTimeout(step, 30);
    };
    step();
  };

  let shown = -2;
  const setItem = (index) => {
    if (index === shown) return;
    shown = index;
    items.forEach((item, i) => {
      item.classList.toggle('is-active', i === index);
      item.classList.toggle('is-done', i < index);
    });
    journey.classList.toggle('is-running', index >= 0);
    journey.style.setProperty('--journey', String(Math.max(0, index) / (items.length - 1)));
    if (index >= 0 && !typedHash) typeHash(randomHash());
    if (index < 0) {
      clearTimeout(typing);
      typedHash = null;
      hashNode.textContent = '0x';
    }
  };

  if (!canAnimate()) {
    hashNode.textContent = display(SAMPLE);
    return;
  }

  // Wide screens: the card is sticky and follows the reader's position.
  const track = () => {
    if (!wideScreen.matches || app.view !== 'home') return;
    const box = list.getBoundingClientRect();
    const progress = Math.min(1, Math.max(0, (innerHeight * 0.55 - box.top) / box.height));
    list.style.setProperty('--story', progress.toFixed(3));
    const inView = box.top < innerHeight && box.bottom > 0;
    section.classList.toggle('is-tracking', inView);
    let active = -1;
    steps.forEach((step, i) => {
      if (step.getBoundingClientRect().top < innerHeight * 0.6) active = i;
    });
    steps.forEach((step, i) => {
      step.classList.toggle('is-active', i === active);
      step.classList.toggle('is-passed', i < active);
    });
    setItem(progress <= 0.02 ? -1 : Math.min(items.length - 1, Math.floor(progress * items.length)));
  };
  scrollListeners.push(track);

  // Narrow screens: no sticky card, the demo plays on its own while visible.
  let timers = [];
  let looping = false;
  const stopLoop = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const loop = () => {
    stopLoop();
    typedHash = null;
    setItem(-1);
    timers.push(setTimeout(() => {
      typeHash(randomHash());
      items.forEach((_, i) => timers.push(setTimeout(() => setItem(i), 700 + i * 900)));
      timers.push(setTimeout(loop, 700 + items.length * 900 + 2400));
    }, 400));
  };
  whileVisible(journey.closest('.journey'), (visible) => {
    const shouldLoop = visible && !wideScreen.matches;
    if (shouldLoop === looping) return;
    looping = shouldLoop;
    if (looping) loop();
    else stopLoop();
  });
  wideScreen.addEventListener('change', () => {
    section.classList.remove('is-tracking');
    steps.forEach((step) => step.classList.remove('is-active', 'is-passed'));
    track();
  });
  track();
}

// ---------- inspector feedback ----------

function celebrate(state) {
  if (!canAnimate()) return;
  if (state === 'confirmed_success') {
    const count = 16;
    for (let i = 0; i < count; i += 1) {
      const particle = element('span', 'burst');
      particle.style.setProperty('--a', `${(i * 360) / count + Math.random() * 14}deg`);
      particle.style.setProperty('--d', `${36 + Math.random() * 30}px`);
      particle.style.animationDelay = `${220 + Math.random() * 80}ms`;
      statusIcon.append(particle);
    }
    setTimeout(() => statusIcon.querySelectorAll('.burst').forEach((node) => node.remove()), 1400);
  } else if (state === 'confirmed_failure' || state === 'lookup_failed') {
    replayAnimation(statusBox, 'is-glitch');
  }
}

// ---------- set-up per view (each runs once) ----------

const started = { home: false, inspector: false };

function ensureHome() {
  if (started.home) return;
  started.home = true;
  splitHeadline();
  initChainScene();
  initPreviewTabs();
  initStory();
}

async function ensureInspector(options = {}) {
  if (started.inspector) return;
  started.inspector = true;
  app.mockState = options.mockState ?? null;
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

function enterView(view, options) {
  if (view === 'home') ensureHome();
  else ensureInspector(options);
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

function start() {
  setTheme(readStoredTheme());
  const view = currentView();
  showView(view);
  updateCounter();
  initOdometers();
  initScrollEffects();
  initReveal();
  initPointerEffects();
  initRouting();
  enterView(view, readUrlOptions());
  document.fonts?.ready.then(moveNavIndicator);
}

start();
