// P3 measurement: how many JSON-RPC calls reach the node when one client
// sends a burst of valid requests to POST /api/inspect?
//
// A counting proxy sits between the API and Anvil, so every call that would
// be billed by a paid provider is counted. Needs Anvil: anvil --chain-id 31337
// Usage: node scripts/burst.ts [--requests 100] [--hashes same|random]
//   same:   every request carries the same real hash (what a normal user would send)
//   random: every request carries a different well-formed hash (what an attacker would send)
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseArgs } from 'node:util';
import { createPublicClient, createWalletClient, http, parseEther } from 'viem';
import { foundry } from 'viem/chains';
import { createApp } from '../backend/src/server.ts';
import { loadNetworks, type NetworkConfig, type NetworkId } from '../backend/src/networks.ts';
import { createReaders } from '../backend/src/rpc.ts';

const { values } = parseArgs({
  options: { requests: { type: 'string', default: '100' }, hashes: { type: 'string', default: 'same' } },
});
const REQUESTS = Number(values.requests);
const RANDOM_HASHES = values.hashes === 'random';

const anvil = loadNetworks().get('anvil')!;
const listen = (server: Server) =>
  new Promise<string>((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));

// 1. A real, successful transaction: the hash Sam would legitimately paste.
const transport = http(anvil.rpcUrl);
const wallet = createWalletClient({ account: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', chain: foundry, transport });
const hash = await wallet.sendTransaction({ to: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8', value: parseEther('0.001') });
await createPublicClient({ chain: foundry, transport }).waitForTransactionReceipt({ hash, pollingInterval: 100 });

// 2. Counting proxy in front of Anvil.
let rpcCalls = 0;
let inFlight = 0;
let peakInFlight = 0;
const proxy = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  rpcCalls += body.trimStart().startsWith('[') ? JSON.parse(body).length : 1;
  inFlight += 1;
  peakInFlight = Math.max(peakInFlight, inFlight);
  try {
    const answer = await fetch(anvil.rpcUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(await answer.text());
  } finally {
    inFlight -= 1;
  }
});
const proxyUrl = await listen(proxy);

// 3. The API under test, with its default settings, reading the node through the proxy.
const networks = new Map<NetworkId, NetworkConfig>([['anvil', { ...anvil, rpcUrl: proxyUrl }]]);
const api = createApp({ networks, readers: createReaders(networks) });
const apiUrl = await listen(api);

// 4. The burst: all requests at once, from the same client.
const started = performance.now();
const responses = await Promise.all(
  Array.from({ length: REQUESTS }, () =>
    fetch(`${apiUrl}/api/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ network: 'anvil', hash: RANDOM_HASHES ? `0x${randomBytes(32).toString('hex')}` : hash }),
    }).then(async (r) => ({ status: r.status, state: (await r.json()).state as string })),
  ),
);
const elapsed = Math.round(performance.now() - started);

const byOutcome = new Map<string, number>();
for (const { status, state } of responses) {
  const key = `HTTP ${status} ${state}`;
  byOutcome.set(key, (byOutcome.get(key) ?? 0) + 1);
}

const hashLabel = RANDOM_HASHES ? 'a different random hash per request' : `same real hash ${hash.slice(0, 10)}…`;
console.log(`Burst of ${REQUESTS} concurrent POST /api/inspect (same client, ${hashLabel}) in ${elapsed} ms`);
for (const [outcome, count] of [...byOutcome].sort()) console.log(`  ${outcome.padEnd(34)} ${count}`);
console.log(`JSON-RPC calls that reached the node: ${rpcCalls}`);
console.log(`Peak concurrent JSON-RPC calls:       ${peakInFlight}`);

api.close();
proxy.close();
