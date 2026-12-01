# Decision table — validated TD7

Order of checks in `POST /api/inspect`. The first matching row wins.

| Step | Condition | State | HTTP | Block | Fee | retryable |
|---|---|---|---|---|---|---|
| 1. Validate input (no RPC call) | network not in allowlist, or hash not `^0x[0-9a-fA-F]{64}$` | `invalid_input` | 400 | – | – | no |
| 2. `getChainId()` | connection error, timeout, or chain ID ≠ expected | `lookup_failed` | 503 | – | – | yes |
| 3. `getTransactionReceipt` | receipt found, `status === 'success'` (0x1) | `confirmed_success` | 200 | yes | yes | no |
| 3. `getTransactionReceipt` | receipt found, `status === 'reverted'` (0x0) | `confirmed_failure` | 200 | yes | yes, never 0 | no |
| 3. `getTransactionReceipt` | connection error | `lookup_failed` | 503 | – | – | yes |
| 4. `getTransaction` (only after `TransactionReceiptNotFoundError`) | tx found, `blockNumber === null` | `pending` | 200 | – | – | yes |
| 4. `getTransaction` | tx found, `blockNumber !== null` | go to step 5 | | | | |
| 5. `getTransactionReceipt` again | receipt found now (mined between steps 3 and 4) | `confirmed_success` / `confirmed_failure` | 200 | yes | yes | no |
| 5. `getTransactionReceipt` again | still no receipt | `receipt_unavailable` | 200 | yes | – | yes |
| 5. `getTransactionReceipt` again | connection error | `lookup_failed` | 503 | – | – | yes |
| 4. `getTransaction` | `TransactionNotFoundError` | `unknown` | 200 | – | – | no |
| 4. `getTransaction` | connection error | `lookup_failed` | 503 | – | – | yes |

Fee: `executionFeeWei = gasUsed * effectiveGasPrice` (BigInt), `executionFeeEth = executionFeeWei / 10^18`
(exact, via `formatEther`). Reference check: 21 000 × 2 gwei = 0.000042 ETH.

Rules:
- Error messages sent to the client are fixed strings. Never forward `err.message` from viem (it can contain the RPC URL, and a Sepolia URL can contain an API key).
- viem transport: short timeout, `retryCount: 0`, so `lookup_failed` appears quickly.
- Race between steps 3 and 4 (transaction mined in between): handled by step 5, which reads the receipt once more.
  A transaction mined after step 5 can still show `receipt_unavailable` once; Retry fixes it.
