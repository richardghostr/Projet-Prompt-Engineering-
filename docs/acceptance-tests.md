# Acceptance tests

Fill the **Observed** and **Status** columns yourselves when you run each row (TD9),
with the date and the actual hash/values. A row is Pass only after it was run.

Setup for every Anvil row: `anvil --chain-id 31337` running, `npm start` running,
browser on http://127.0.0.1:3001, network "Anvil (local)".

| ID | Scenario | Initial conditions / data | Action | Expected | Automated by | Observed | Status |
|---|---|---|---|---|---|---|---|
| A1 | Successful transaction | `scripts/fixtures.sh success` → hash | Paste hash, Inspect | Confirmed Success, block number, fee shown | `test:anvil` A1, `inspector.test.ts` | | |
| A2 | Reverted transaction | `scripts/fixtures.sh revert` → hash | Paste hash, Inspect | Confirmed Failure, block number, fee **> 0** equal to `cast receipt <hash>` gasUsed × effectiveGasPrice | `test:anvil` A2, `inspector.test.ts` | | |
| A3 | Fee arithmetic | 21 000 gas, 2 gwei (A1 fixture uses exactly these) | Inspect the A1 hash | 0.000042 ETH (42000000000000 wei) | `fees.test.ts`, `test:anvil` A1 | | |
| A4 | Transaction not mined | `scripts/fixtures.sh pending` → hash | Inspect, then `scripts/fixtures.sh mine`, then Refresh | Pending (no fee), then Confirmed Success | `test:anvil` A4, `inspector.test.ts` | | |
| A5 | Hash never sent | `scripts/fixtures.sh unknown` → hash | Paste hash, Inspect | Unknown on this network | `test:anvil` A5, `inspector.test.ts` | | |
| A6 | Malformed hash | `0x1234` | Inspect | Invalid input, format explained, no node call | `validation.test.ts`, `server.test.ts` | | |
| A7 | Node unreachable | Stop Anvil | Inspect a valid hash, restart Anvil, Retry | Lookup failed + Retry; after restart, the real state | `test:anvil` A7, `inspector.test.ts`, `server.test.ts` | | |
| A8 | Mined, receipt missing | Scripted JSON-RPC node: `eth_getTransactionReceipt` → null, `eth_getTransactionByHash` → block 0x9 | `npm test` | Receipt unavailable, block 9, no status, no fee | `rpc-node.test.ts` (real viem over HTTP), `inspector.test.ts` | | |
| A9 | Mined between the two calls | Fake node: receipt missing at first, present at the re-check | `npm test` | Confirmed Success, not Receipt unavailable | `inspector.test.ts` | | |

Note on A8: Anvil always serves a receipt once a transaction is mined, so this state cannot be
reproduced on Anvil. It is tested through the real viem client against a scripted JSON-RPC
server, not against a real blockchain node — state this limit in the report.

## Extra security checks

| ID | Check | Automated by | Observed | Status |
|---|---|---|---|---|
| S1 | RPC URL (with API key) never appears in an API response, even when viem's error message contains it | `inspector.test.ts`, `server.test.ts` | | |
| S2 | Network outside the allowlist (`mainnet`, a URL, `__proto__`) is rejected | `validation.test.ts` | | |
| S3 | Text in the hash field ("Ignore previous instructions…") is only an invalid hash | `validation.test.ts` | | |
| S4 | Only `/`, `/app.js`, `/style.css` are served; `/.env` and other paths give 404 | `server.test.ts` | | |
| S5 | A burst of 100 requests with random hashes from one client: at most 10 admitted per minute, at most 5 at once, the rest get 429/503 with no RPC call | `rate-limit.test.ts`, `npm run measure:burst` (needs Anvil) | | |
