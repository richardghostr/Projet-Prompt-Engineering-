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
  The CI workflow was only replayed locally step by step — it has not run on GitHub yet.
- **Proposed but left to the team (real prompts):** a security finding found with P3 (no rate limit on
  /api/inspect), and a V1 → V2 revision of P2.

## P2 — Decision table then `inspect()` implementation (prompt chain)

_(TD8 — keep V1 and V2 if the prompt is revised)_

## P3 — Verification & security review

_(TD9)_
