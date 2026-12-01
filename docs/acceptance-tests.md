# Acceptance tests

Setup for every Anvil row: `anvil --chain-id 31337` running, `npm start` running,
browser on http://127.0.0.1:3001, network "Anvil (local)".

| ID | Scenario | Initial conditions / data | Action | Expected | Automated by | Observed | Status |
|---|---|---|---|---|---|---|---|
| A1 | Successful transaction | `scripts/fixtures.sh success` → hash | Paste hash, Inspect | Confirmed Success, block number, fee shown | `test:anvil` A1, `inspector.test.ts` | 2026-12-01 — hash `0xb575…ee54`, `Confirmed Success`, block `#1`, fee `0.000042 ETH` | Pass |
| A2 | Reverted transaction | `scripts/fixtures.sh revert` → hash | Paste hash, Inspect | Confirmed Failure, block number, fee **> 0** equal to `cast receipt <hash>` gasUsed × effectiveGasPrice | `test:anvil` A2, `inspector.test.ts` | 2026-12-01 — hash `0xc39e…2a21`, `Confirmed Failure`, block `#3`, fee `0.000037100243922966 ETH` (`21,006 × 1,766,173,661 wei`) | Pass |
| A3 | Fee arithmetic | 21 000 gas, 2 gwei (A1 fixture uses exactly these) | Inspect the A1 hash | 0.000042 ETH (42000000000000 wei) | `fees.test.ts`, `test:anvil` A1 | 2026-12-01 — `21,000 gas × 2 gwei = 42,000,000,000,000 wei` (`0.000042 ETH`) | Pass |
| A4 | Transaction not mined | `scripts/fixtures.sh pending` → hash | Inspect, then `scripts/fixtures.sh mine`, then Refresh | Pending (no fee), then Confirmed Success | `test:anvil` A4, `inspector.test.ts` | 2026-12-01 — hash `0x8cd5…0ad3`, `Pending` (no fee) at 21:30:32; after `mine` + Refresh → `Confirmed Success`, block `#4`, fee `0.000035081257533 ETH` | Pass |
| A5 | Hash never sent | `scripts/fixtures.sh unknown` → hash | Paste hash, Inspect | Unknown on this network | `test:anvil` A5, `inspector.test.ts` | 2026-12-01 — hash `0x556b…3f5e`, `Unknown on this network` (no retry offered) | Pass |
| A6 | Malformed hash | `0x1234` | Inspect | Invalid input, format explained, no node call | `validation.test.ts`, `server.test.ts` | 2026-12-01 — input `0x1234`, `Invalid input` ("64 hexadecimal characters after 0x (this one has 4)"), no RPC call | Pass |
| A7 | Node unreachable | Stop Anvil | Inspect a valid hash, restart Anvil, Retry | Lookup failed + Retry; after restart, the real state | `test:anvil` A7, `inspector.test.ts`, `server.test.ts` | 2026-12-01 — Anvil stopped: `Lookup failed` + Retry on `0xb575…ee54` (21:33:27); after restart + Retry: `Unknown on this network` on fresh chain (21:33:58) | Pass |
| A8 | Mined, receipt missing | Scripted JSON-RPC node: `eth_getTransactionReceipt` → null, `eth_getTransactionByHash` → block 0x9 | `npm test` | Receipt unavailable, block 9, no status, no fee | `rpc-node.test.ts` (real viem over HTTP), `inspector.test.ts` | 2026-12-01 — `npm test` (`rpc-node.test.ts` & `inspector.test.ts`): `receipt_unavailable`, block `9`, no status, no fee | Pass |
| A9 | Mined between the two calls | Fake node: receipt missing at first, present at the re-check | `npm test` | Confirmed Success, not Receipt unavailable | `inspector.test.ts` | 2026-12-01 — `npm test` (`inspector.test.ts`): `confirmed_success` returned on receipt re-check | Pass |

Note on A8: Anvil always serves a receipt once a transaction is mined, so this state cannot be
reproduced on Anvil. It is tested through the real viem client against a scripted JSON-RPC
server, not against a real blockchain node — state this limit in the report.

Note on A7: Anvil restarts on an empty chain, so the A1 hash no longer exists after the restart.
`Unknown on this network` is therefore the correct state there; what A7 checks is that the node
error gives `Lookup failed` + Retry and that Retry reaches the node again once it is back.

## Extra security checks

| ID | Check | Automated by | Observed | Status |
|---|---|---|---|---|
| S1 | RPC URL (with API key) never appears in an API response, even when viem's error message contains it | `inspector.test.ts`, `server.test.ts` | 2026-12-01 — `npm test` (57/57 pass): fixed generic message returned, viem error text (with RPC URL) never forwarded | Pass |
| S2 | Network outside the allowlist (`mainnet`, a URL, `__proto__`) is rejected | `validation.test.ts` | 2026-12-01 — `npm test`: HTTP 400 `invalid_input` before any RPC call | Pass |
| S3 | Text in the hash field ("Ignore previous instructions…") is only an invalid hash | `validation.test.ts` | 2026-12-01 — `npm test`: rejected as `invalid_input` by strict regex | Pass |
| S4 | Only `/`, `/app.js`, `/style.css` are served; `/.env` and other paths give 404 | `server.test.ts` | 2026-12-01 — `npm test`: HTTP 404 on `/.env` and unlisted paths | Pass |
| S5 | A burst of 100 requests with random hashes from one client: at most 10 admitted per minute, at most 5 at once, the rest get 429/503 with no RPC call | `rate-limit.test.ts`, `npm run measure:burst` (needs Anvil) | 2026-12-01 — `measure:burst`: 5×200, 5×503, 90×429; 11 RPC calls total (peak 5 concurrent) | Pass |