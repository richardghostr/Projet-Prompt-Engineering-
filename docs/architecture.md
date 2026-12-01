# Architecture

## Components

```mermaid
flowchart LR
  B[Browser<br/>index.html + app.js] -- "POST /api/inspect<br/>{network, hash}" --> S[Node server<br/>server.ts]
  S --> V[validation.ts<br/>allowlist + hash format]
  S --> I[inspector.ts<br/>decision table]
  I --> F[fees.ts<br/>BigInt fee]
  I -- "JSON-RPC via viem (rpc.ts)" --> N[(Node<br/>Anvil 31337 / Sepolia 11155111)]
  S -- "InspectResponse (JSON, big numbers as strings)" --> B
```

No smart contract is deployed: everything comes from the node
(`eth_chainId`, `eth_getTransactionReceipt`, `eth_getTransactionByHash`).
RPC URLs live in `.env` on the server only.

## Feature workflow: inspecting a hash

```mermaid
flowchart TD
  A[User picks network, pastes hash, clicks Inspect] --> B{Hash format OK?<br/>client check}
  B -- no --> X1[Invalid input<br/>no request sent]
  B -- yes --> C[POST /api/inspect]
  C --> D{Network in allowlist<br/>and hash 0x + 64 hex?}
  D -- no --> X2[400 Invalid input<br/>no RPC call]
  D -- yes --> E[eth_chainId]
  E -- error or wrong chain --> L[503 Lookup failed<br/>Retry]
  E -- ok --> G[eth_getTransactionReceipt]
  G -- network error --> L
  G -- receipt status 0x1 --> S1[Confirmed Success<br/>block + fee]
  G -- receipt status 0x0 --> S2[Confirmed Failure<br/>block + fee]
  G -- no receipt --> H[eth_getTransactionByHash]
  H -- network error --> L
  H -- not found --> U[Unknown on this network]
  H -- found, blockNumber null --> P[Pending<br/>Refresh]
  H -- found, blockNumber set --> R[Receipt unavailable<br/>Retry]
  L -. Retry .-> C
  P -. Refresh .-> C
  R -. Retry .-> C
```

Evidence returned for the report: the receipt (`status`, `blockNumber`, `gasUsed`,
`effectiveGasPrice`) or the transaction record (`blockNumber`), plus the network name and chain ID.
