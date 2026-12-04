# DeFi Transaction Inspector

ESILV Prompt Engineering final project — Subject 4.
Group: Richard (blockchain/RPC), Oussama (validation, tests, security), Clément (frontend, docs).

Having a transaction hash does not tell you whether the transaction was mined, or whether it worked.
This app takes a network and a hash, asks the node, and answers with one of seven states:

| State | Meaning |
|---|---|
| Pending | The node knows the transaction, but it is not in a block yet |
| Confirmed Success | In a block, receipt status `0x1` — block and fee shown |
| Confirmed Failure | In a block, receipt status `0x0` — the fee was still paid, so it is shown |
| Receipt unavailable | In a block, but the node returned no receipt — retry |
| Unknown on this network | Neither a receipt nor a transaction — check the hash and network |
| Lookup failed | The node could not be reached (or is on the wrong chain) — retry |
| Invalid input | Not `0x` + 64 hex characters — rejected before any node call |

Fee: `executionFeeWei = gasUsed × effectiveGasPrice` from the receipt, divided by 10^18 for ETH,
computed with BigInt end to end. The exact rules are in [docs/decision-table.md](docs/decision-table.md).

## Stack

- Node.js 24 LTS, TypeScript run directly by Node (type stripping, no build step)
- [viem](https://viem.sh) 2 for JSON-RPC calls
- Plain HTML/CSS/JS frontend, served by the same Node server
- Foundry (Anvil, cast) for the local chain; Sepolia optional
- Tests: `node --test`

## Prerequisites

- Node.js 24 (`node --version`)
- Foundry (`anvil --version`, `cast --version`). On Windows, install from Git Bash:
  `curl -L https://foundry.paradigm.xyz | bash`, then open a new terminal and run `foundryup`.

## Install and configure

```bash
npm install
cp .env.example .env
```

`.env` holds the RPC URLs. Anvil works with the defaults. To enable Sepolia, set `SEPOLIA_RPC_URL`
to an endpoint from a node provider; it stays on the server and is never sent to the browser.

## Run

Terminal 1 — local chain (leave it open; keep the printed test keys out of screenshots):

```bash
anvil --chain-id 31337
```

Terminal 2 — API and frontend:

```bash
npm start
```

Open http://127.0.0.1:3001 (home page), then **Inspect a transaction** (or go straight to
http://127.0.0.1:3001/inspector), pick "Anvil (local)", paste a hash, click **Inspect**.

Without a node, `http://127.0.0.1:3001/inspector?mock=<state>` makes every inspection return the
sample file `frontend/mocks/<state>.json` (clearly labelled on screen as not live), for example
`?mock=receipt_unavailable`. Adding `&hash=0x…` pre-fills the field and runs the inspection once.

## Test

```bash
npm test               # unit, API and scripted-node tests, no Anvil needed (51 tests)
npm run test:coverage  # same tests + line/branch coverage of backend/src
npm run test:anvil     # integration tests, needs Anvil running (5 tests)
npm run typecheck      # TypeScript check
```

Three levels of tests:

- `fake-reader.ts` — a fake node object: every branch of the decision table, quickly.
- `rpc-node.test.ts` — a scripted JSON-RPC server behind the real viem client: checks how
  raw node answers (null receipt, JSON-RPC error, HTTP 500, wrong chain) become states.
  This is how *Receipt unavailable* is tested over real HTTP: Anvil always returns a
  receipt once a transaction is mined, so it cannot produce that state.
- `anvil.integration.ts` — real transactions on a real Anvil node.

GitHub Actions (`.github/workflows/ci.yml`) runs all of them, Anvil included, on every push.

## Package the submission

```bash
npm run report    # builds report/report-en.pdf and report/report-fr.pdf (needs XeLaTeX)
npm run package   # packs them into dist/Group07.zip
```

Creates `dist/Group07.zip` → `Group07/` with `Group07_Report_EN.pdf`, `Group07_Report_FR.pdf`
and `code.zip` (sources, tests, docs, report sources, lock file, `.env.example`; no `node_modules`,
no `.env`). To pack a single other report instead: `npm run package -- --group Name --report file.pdf`.
Then unzip it in an empty folder and run `npm ci && npm test` to check it reproduces.

## Demo scenarios

`scripts/fixtures.sh` (run from Git Bash, with Anvil running) creates transactions and prints their hash:

```bash
scripts/fixtures.sh success   # 21 000 gas at 2 gwei -> Confirmed Success, fee 0.000042 ETH
scripts/fixtures.sh revert    # call to a contract that always reverts -> Confirmed Failure, fee > 0
scripts/fixtures.sh pending   # turns automine off and sends -> Pending
scripts/fixtures.sh mine      # mines one block, automine back on -> same hash becomes Confirmed Success
scripts/fixtures.sh unknown   # well-formed hash never sent -> Unknown on this network
```

- Invalid input: type `0x1234`.
- Lookup failed: stop Anvil (Ctrl+C in terminal 1), click Inspect, restart Anvil, click Retry.

## Project layout

```
backend/src/
  types.ts        API contract shared by backend and frontend
  networks.ts     allowlist of networks (id -> chain ID + RPC URL)
  validation.ts   request and hash validation (before any RPC call)
  fees.ts         gasUsed x effectiveGasPrice, BigInt only
  inspector.ts    the decision table: receipt -> transaction -> state
  rpc.ts          viem clients (5 s timeout, no automatic retry)
  server.ts       HTTP server: POST /api/inspect, GET /api/networks, static frontend
backend/test/     node --test suites + Anvil integration tests
frontend/         index.html, app.js, style.css, favicon.svg; mocks/ = one example response per state
scripts/          fixtures.sh (Anvil demo transactions), package.ts (submission ZIP)
.github/          CI workflow (GitHub Actions)
docs/             decision table, architecture diagrams, acceptance tests, prompt log
```

## API

`POST /api/inspect` with `Content-Type: application/json`:

```json
{ "network": "anvil", "hash": "0x…" }
```

Always answers with the same shape (`backend/src/types.ts`); fields that do not apply are `null`,
big numbers are decimal strings. HTTP 200 for a classified transaction, 400 for invalid input,
503 when the lookup failed. `GET /api/networks` lists the available networks (without RPC URLs).

Each inspection can cost up to four JSON-RPC calls, so `POST /api/inspect` is limited
(see [docs/prompts/P3.md](docs/prompts/P3.md)): `RATE_LIMIT_PER_MINUTE` per client (default 10,
HTTP 429 + `Retry-After` beyond it) and `MAX_CONCURRENT_INSPECTIONS` at once (default 5, HTTP 503).
`npm run measure:burst` (with Anvil running) counts the RPC calls caused by a burst of 100 requests.
