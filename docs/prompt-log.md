# Prompt log

Update at the end of every session. Only real prompts, quoted exactly.
Never write that an AI answer was used as is if we changed it.

## P1 — Project planning & architecture

- **Date:** 2026-12-01 (TD7)
- **Tool / model:** Claude Code — Claude Opus 5.5
- **Exact prompt:** [prompts/P1-planning.md](prompts/P1-planning.md) (original text, unchanged)
- **Technique from class:** structured prompt (role, context, constraints, expected output) + task decomposition into 10 deliverables (CM2, CM3)
- **What we needed:** turn the Subject 4 brief into user stories, a decision table, an API contract, a split of work and a 4-session plan.
- **Output excerpt:** a decision table ordering the checks — validate the hash before any RPC call,
  `getChainId`, then `getTransactionReceipt` (status 0x1 → Confirmed Success, 0x0 → Confirmed Failure
  with a fee "never 0"), then `getTransaction` only if the receipt is missing (`blockNumber` null →
  Pending, set → Receipt unavailable, not found → Unknown), any connection error → Lookup failed.
  Also: seven Given/When/Then stories, the `POST /api/inspect` contract (same JSON shape for every state,
  big numbers as strings, 200 / 400 / 503), a minute-by-minute plan for TD7–TD10, a risk table, and
  the P1/P2/P3 plan.
- **How we checked it:**
  - the assistant built the table from the guide (Subject 4, pp. 25-26); we then checked it against
    the raw answers of our own Anvil node for success, revert, pending, unknown hash and stopped node
    (see [prompts/P2.md](prompts/P2.md), "Evidence");
  - the contract and the table by implementing them: 57 automated tests + 5 Anvil integration tests
    pass, CI green.
- **Kept / changed / rejected:**
  - Kept: the seven-state decision table (later written to `docs/decision-table.md`), the API contract,
    the three roles, the idea of a fake node so every state can be tested without Anvil.
  - Changed: language and frontend were left open by the draft; we chose TypeScript run directly by
    Node 24 and a plain HTML/JS frontend. During implementation, the pending case was produced with
    `evm_setAutomine false` on the same node instead of a second `anvil --no-mining`, and the table
    gained a second receipt read (race between the two calls) and the rule from P2-V2 for missing gas
    fields.
  - Rejected: React/Vite for the frontend (one screen, time better spent on tests); Sepolia was kept
    optional and has not been tested.
- **Team decisions after reading the draft:** TypeScript (run directly by Node 24), plain HTML/JS frontend, roles M1 Richard / M2 Oussama / M3 Clément.
- **Deviation from our own prompt:** rule 10.1 asked "ne développe pas tout en une seule fois", yet we
  later asked the assistant to generate all the files at once (see the next entry). The code was
  then checked by tests, but it was not built step by step as planned.

## Code generation request (not one of P1-P3 yet — decide how to report it)

- **Date:** 2026-12-01
- **Tool / model:** Claude Code — Claude Opus 5.5
- **Exact prompt:** "finis de generer tous les fichiers du projet"
- **What happened:** the assistant generated the whole backend, tests, frontend, Anvil fixture script and docs in one go,
  from the plan validated after P1 (it did not follow the planned P2 chain step by step).
- **What the assistant checked while generating:** typecheck, `npm test`, `npm run test:anvil` against a local Anvil,
  and the 7 states through the real HTTP API. One of its own test expectations was wrong
  (large-fee test: it expected 26 digits, the correct product has 23) — the code was right, the test value was fixed.
- **Still to do by the team:** read and understand every file, re-run the tests yourselves, fill
  docs/acceptance-tests.md with your own observed results. Be honest in the report about how the code was produced.

## Improvement requests (assistant work, not one of P1-P3)

- **Date:** 2026-12-01 — Claude Code, Claude Opus 5.5
- **Prompts:** "tu as des ameliorations a proposer pour improve le projet ?" then "fais c, d, e, g et h"
- **Done:** re-check of the receipt before `receipt_unavailable` (race between calls), scripted JSON-RPC
  node tests through real viem, `npm run test:coverage`, `npm run package` (submission ZIP), GitHub Actions CI.
- **Checked by the assistant:** 51 unit tests + 5 Anvil tests pass; coverage 95.6 % lines of backend/src;
  the ZIP was extracted with Windows Expand-Archive and `npm ci && npm test` passed inside it.
  The CI workflow first failed on GitHub (`foundryup` download error); after switching to a pinned
  Foundry tarball checked by sha256, it runs green.
- **Proposed but left to the team (real prompts):** a security review (done as P3) and a V1 → V2
  revision of the decision table (done as P2).

## Frontend redesign requests (assistant work, not one of P1-P3)

- **Date:** 2026-12-04 — Claude Code, Claude Opus 5.5
- **Exact prompts:** [prompts/frontend-redesign.md](prompts/frontend-redesign.md) (original text,
  unchanged):
  1. "MASTER PROMPT — DEFI TRANSACTION INSPECTOR / Complete Frontend Redesign, UX Engineering &
     Functional Reliability" (role, audit first, 7 states, design system, landing page, accessibility,
     security, test report with Passed / Failed / Not tested / Partially verified only);
  2. "ameliore moi la page de transaction inspector , tu peux mieux faire partout"
- **Technique:** structured prompt with role, constraints and required deliverables; then a short
  open follow-up.
- **What the audit found:** `frontend/mocks/*.json` existed but nothing served or used them; the server
  only served `/`, `/app.js`, `/style.css` with CSP `default-src 'self'` (no inline script or style).
- **Done:**
  - home page on `/` and inspector on `/inspector` (same `index.html`, both routes added to the fixed
    static list in `server.ts`);
  - mock mode `/inspector?mock=<state>` (the 7 mock files added one by one to that list);
  - all existing DOM ids kept, API contract unchanged;
  - 4-step stepper that only marks confirmed facts, fee shown only when gasUsed × effectiveGasPrice
    equals the fee in wei, out-of-order answers ignored, 25 s timeout;
  - second request: two-column inspector, empty state, recent inspections (browser only), sample links,
    next-step advice, opt-in auto-refresh for Pending (every 15 s), raw API response, copy link,
    `/` shortcut.
- **Checked by the assistant:** typecheck and 57/57 tests (`server.test.ts` extended for `/inspector`
  and the mock routes); headless Chrome screenshots of the 7 states in mock mode, and of Pending,
  Confirmed Success, Confirmed Failure and Unknown through the real API on Anvil, in light and dark
  themes and at 390 px.
- **Not tested:** keyboard navigation, clipboard copy, the `/` shortcut, the auto-refresh firing, live
  HTTP 500 and timeout paths.
- **Animation and polish pass** (prompts 3 and 4 in the same file, a later session):
  - Constraints found first: fixed static file list and CSP `default-src 'self'`, so no library or
    web font; JS only sets CSS custom properties through the CSSOM. One backend line (prompt 5):
    `/favicon.svg` added to the static list, with a check in `server.test.ts`.
  - Home: network-graph canvas behind the hero (runs only while visible), gradient headline, staggered
    entrance, animated "Demo" journey card (illustrative random hash, checks light up in order),
    stats strip with count-up, scroll-reveal sections, pointer spotlight and tilt on cards, rotating
    gradient borders, scroll progress bar, circular theme-switch transition (View Transitions API
    where supported).
  - Inspector: hash typing progress bar, shake on invalid input, loading bar on the result card,
    stroke-drawn status icons, stepper connectors filled one after the other, fee digits that resolve
    left to right and always end on the exact string from the API, toast exit animation.
  - Every effect is off under `prefers-reduced-motion`; without JS all content stays visible.
- **Checked by the assistant (animation pass):** `node --check frontend/app.js`; headless Chrome
  screenshots (dark theme, 1440 px) of the home page and of Confirmed Success and Pending in mock
  mode, served by a static preview with the same CSP (Node 24 was not available on that machine).
  The 390 px screenshot was cut on the right for both the old and the new version: a headless window
  size limit, not a layout change.
- **Not tested (animation pass, first version):** `npm test` and `npm run typecheck` locally (Node 20
  only; CI ran them and passed), the real API on Anvil, Firefox/Safari, a real phone.
- **Review pass (prompt 5):** the assistant re-read its own diff and tested with a Chrome DevTools
  Protocol script (true 390 px mobile emulation, forced light/dark, reduced motion, print media,
  scripted typing/clicks, console and CSP error capture). Found and fixed:
  - the CSS that replaced the default view transition for the theme switch also cancelled the
    cross-fade between "/" and "/inspector" (now scoped to a class set only during the switch);
  - printing the home page before scrolling printed most sections blank (reveal styles; print
    stylesheet added, checked: 0 hidden sections in print media);
  - a 404 on `/favicon.ico` on every page load (SVG favicon added);
  - `will-change` kept on tilt cards at all times, `filter: blur()` animated on large blocks, one
    animation frame per pointer event, hero network rebuilt on every mobile address-bar resize;
  - step labels appearing before their step in the result animation.
  - Added: a countdown bar for the Pending auto-refresh, and the hero backdrop on the inspector.
- **Checked by the assistant (review pass):** no console or CSP error on either view; no horizontal
  overflow at 390 px; under reduced motion nothing is hidden, icons are fully drawn and the fee is
  exact at once; invalid input shakes and shows the error; the fee ends on `0.000042` after the
  animation; the countdown bar starts and stops with the toggle; 60 frames/s on the home page
  (headless, no GPU).
- **Not tested (review pass):** the real API on Anvil, Firefox/Safari, a real phone, a screen reader.
- **Motion v2 (prompt 6):**
  - Research first (web search): motion should confirm actions, show progress or guide the eye,
    UI transitions around 200–300 ms and exits shorter than entrances, never motion alone for
    meaning (NN/g, Toptal, Colorado DCS design tokens); interactive 3D heroes are now common on
    product pages (Muzli, Lovable); same-document View Transitions are Baseline since Firefox 144
    (web.dev).
  - Home ↔ Inspector now change in the page (History API) with a View Transition: the nav stays,
    the old page recedes, the new one rises, the clicked call-to-action morphs into the inspector
    form and back; links with a query string (mock mode) still load a full page. Focus moves to the
    new page's heading. Fallback without the API: a simple rise; with reduced motion: instant.
  - Hero: isometric "simulated chain" on canvas (transactions fly from a mempool into the forming
    block, the block seals, the chain advances; pointer parallax and hover lift), words of the
    title rise one by one, "Clearly." decodes from hex characters.
  - Odometer stats, preview card with Success / Failure / Pending tabs (autoplay that stops once the
    user picks a tab, arrow keys per the WAI-ARIA tabs pattern), "How it works" as a scroll story
    with a sticky card, state cards that flip in and animate their own icon on hover, magnetic
    buttons, sliding nav indicator; inspector: particle burst on success, glitch on failure,
    scanning line while loading.
  - Content fix found while building the story card: the home page listed `eth_getTransactionByHash`
    before the receipt; `backend/src/inspector.ts` calls `eth_chainId`, then the receipt, then the
    transaction only without a receipt. The card now follows that order.
- **Checked by the assistant (motion v2):** with the DevTools Protocol script: no console or CSP
  error; navigation without reload (a page marker survives), back/forward, focus on the new
  heading, mock links still reload; blocks seal and the counter advances; odometer targets and
  screen-reader text; tabs by click and arrow keys, autoplay stops after user input; story step and
  card item match at each step; success burst cleaned up; 0 hidden sections after scrolling, in
  print and with reduced motion; no horizontal scroll at 390 px; screenshots in light, dark and
  mobile.
- **Not tested (motion v2):** Firefox/Safari (only Chrome was available), a real phone, a screen
  reader, the real API on Anvil in the browser.

## P2 — Decision table (V1 → V2), then `inspect()` implementation (prompt chain)

- **Date:** 2026-12-01 (TD8), each run in a new conversation
- **Tool / model:** ChatGPT — GPT-6. Prompts drafted with Claude Code (Claude Opus 5.5) from our
  observed node answers and team decisions, reviewed and sent to GPT-6 by the team.
- **Exact prompts:** [prompts/P2.md](prompts/P2.md) (V1, V2 and chain step 2, unchanged)
- **Technique from class:** V1 zero-shot; V2 structured prompt with task data (raw node answers) and
  explicit constraints; then prompt chaining (table checked by the team → implementation prompt).
- **What we needed:** a decision table for the seven states, then a check that this table is precise
  enough to be implemented by someone else.
- **Output excerpt:**
  - V1: rules R1–R5, but no rule marks FAILED (contradicts its own section 3); invalid input, unknown
    hash and node errors all end in UNKNOWN; hash checked with `is_address` (20 bytes).
  - V2: 8 rows covering the seven states, receipt first then transaction only if the receipt is null,
    fee on revert, plus a list of ambiguous rules (e.g. missing gas fields → keep the state, no fee).
  - Chain step 2: a TypeScript `inspect()` with the right routing, but `bigint` returned where the
    prompt asked for decimal strings.
- **How we checked it:**
  - V1 and V2 scored on the same six criteria, fixed before reading V2, against the raw answers of our
    Anvil node: **V1 1/6 → V2 6/6**;
  - V2 compared with our implementation: it missed the chain-ID check and the race between the two
    calls (invisible to the grid);
  - the generated `inspect()` type-checked and run against our 16 inspector tests
    (`docs/prompts/p2-check/run.sh`): **8/16 pass, 4 type errors** — `JSON.stringify` would throw
    on `bigint`, so every confirmed transaction would end in HTTP 500.
- **Kept / changed / rejected:**
  - Kept: V2's rule for a receipt without gas fields (adopted in `backend/src/inspector.ts`, commit
    `3756c44`); V2's table as an independent cross-check; the routing of the generated code as
    evidence only (no code copied).
  - Changed: the prompt from V1 to V2 (task data, seven named states, explicit constraints — several
    changes at once, so the gain cannot be attributed to one of them); V2's table before step 2
    (row 0 chain-ID check, rows 7–9 receipt re-check).
  - Rejected: V1's output entirely; V2's retry on Unknown (team decision: let Sam check the hash and
    the network); the generated `inspect()` — our implementation stays.
- **What we learned:** a fluent answer can contradict itself; a grid fixed in advance does not catch
  omissions; one ignored instruction broke an otherwise correct function, and only the type checker
  and the tests showed it.

## P3 — Verification & security review

- **Date:** 2026-12-01 (TD9), new conversation, no hint about the expected issue
- **Tool / model:** ChatGPT — GPT-6
- **Exact prompt:** [prompts/P3.md](prompts/P3.md) (unchanged; input = full `backend/src/server.ts`,
  which contains no credential)
- **Technique from class:** critique by the model (CM3 "critique and revision"), then independent
  verification by our own measurement.
- **What we needed:** one concrete security concern in the API, with a way to prove it and prove the fix.
- **Output excerpt:** "Denial of Service (DoS) through unbounded concurrent RPC requests" — no rate
  limit or concurrency control in `handleInspect()`; risk: exhausting the paid provider's quota;
  safeguard: 10 requests per minute per IP, a global concurrency limit, HTTP 429, Redis for several
  instances; check: 100 simultaneous `curl` with `"network":"ethereum"`.
- **How we checked it:**
  - the model's check would have proved nothing: `ethereum` is not in our allowlist, so all requests
    get HTTP 400 before any RPC call;
  - our own measurement, `scripts/burst.ts` (counting proxy between the API and Anvil), 100
    concurrent requests: same hash → 2 calls (viem deduplicates identical requests); a random hash per
    request → **201 calls, peak 94** concurrent;
  - after the fix, same burst: **11 calls, peak 5**; `backend/test/rate-limit.test.ts` (6 tests),
    full suite 57/57 pass.
- **Kept / changed / rejected:**
  - Kept: the diagnosis; 10 requests per minute per IP; a global concurrency limit (5, our number);
    HTTP 429 with `Retry-After`.
  - Changed: the test method (counting proxy + random hashes instead of one fixed hash on a network we
    do not allow).
  - Rejected: Redis — single instance, an in-memory limiter is enough.
- **Limits recorded:** per-IP limit shares one address behind a reverse proxy (`X-Forwarded-For`
  ignored on purpose); several IPs can still multiply the load; counters reset on restart.
