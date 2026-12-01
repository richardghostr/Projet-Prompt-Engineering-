// End-to-end through the real viem client (rpc.ts) against a scripted JSON-RPC
// server. Unlike fake-reader.ts, this checks how viem turns raw node answers
// (null receipt, JSON-RPC error, HTTP 500...) into the errors inspector.ts expects.
// It is also the only way to reach "receipt unavailable" over real HTTP:
// Anvil always serves a receipt once a transaction is mined.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Hash } from 'viem';
import { inspect } from '../src/inspector.ts';
import { createReader } from '../src/rpc.ts';

const HASH = ('0x' + '34'.repeat(32)) as Hash;
const ANVIL = { id: 'anvil', name: 'Anvil (local)', chainId: 31337 };
const ADDRESS_A = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const ADDRESS_B = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const BLOCK_HASH = '0x' + '56'.repeat(32);

// Raw JSON-RPC objects, shaped like what Anvil returns.
function rawTransaction(blockNumber: string | null) {
  return {
    hash: HASH,
    blockHash: blockNumber ? BLOCK_HASH : null,
    blockNumber,
    transactionIndex: blockNumber ? '0x0' : null,
    from: ADDRESS_A,
    to: ADDRESS_B,
    nonce: '0x0',
    gas: '0x5208',
    gasPrice: '0x77359400',
    value: '0x0',
    input: '0x',
    type: '0x0',
    chainId: '0x7a69',
    v: '0xf4f5',
    r: '0x' + '11'.repeat(32),
    s: '0x' + '22'.repeat(32),
  };
}

function rawReceipt(status: '0x1' | '0x0') {
  return {
    transactionHash: HASH,
    transactionIndex: '0x0',
    blockHash: BLOCK_HASH,
    blockNumber: '0x9',
    from: ADDRESS_A,
    to: ADDRESS_B,
    cumulativeGasUsed: '0x5208',
    gasUsed: '0x5208', // 21 000
    effectiveGasPrice: '0x77359400', // 2 gwei
    contractAddress: null,
    logs: [],
    logsBloom: '0x' + '00'.repeat(256),
    status,
    type: '0x0',
  };
}

// What the scripted node answers. `http500` makes every request fail at HTTP level.
type Script = {
  chainId?: string;
  receipt?: unknown;
  transaction?: unknown;
  rpcError?: string; // method that answers with a JSON-RPC error
  http500?: boolean;
};

let script: Script = {};
let server: Server;
let url: string;

before(async () => {
  server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { id, method } = JSON.parse(body);
    if (script.http500) {
      res.writeHead(500).end('internal error');
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    if (script.rpcError === method) {
      res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32603, message: 'Internal error' } }));
      return;
    }
    const results: Record<string, unknown> = {
      eth_chainId: script.chainId ?? '0x7a69',
      eth_getTransactionReceipt: script.receipt ?? null,
      eth_getTransactionByHash: script.transaction ?? null,
    };
    res.end(JSON.stringify({ jsonrpc: '2.0', id, result: results[method] ?? null }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => new Promise<void>((done) => server.close(() => done())));

beforeEach(() => {
  script = {};
});

const run = () => inspect(createReader({ ...ANVIL, id: 'anvil', rpcUrl: url }), ANVIL, HASH);

test('receipt status 0x1 -> confirmed_success, fee 0.000042 ETH (21 000 gas x 2 gwei)', async () => {
  script = { receipt: rawReceipt('0x1') };
  const result = await run();
  assert.equal(result.state, 'confirmed_success');
  assert.equal(result.blockNumber, '9');
  assert.equal(result.executionFeeEth, '0.000042');
});

test('receipt status 0x0 -> confirmed_failure with the same non-zero fee', async () => {
  script = { receipt: rawReceipt('0x0') };
  const result = await run();
  assert.equal(result.state, 'confirmed_failure');
  assert.equal(result.executionFeeWei, '42000000000000');
});

test('null receipt + transaction with null blockNumber -> pending', async () => {
  script = { transaction: rawTransaction(null) };
  assert.equal((await run()).state, 'pending');
});

test('null receipt + transaction in block 0x9 -> receipt_unavailable (over real HTTP)', async () => {
  script = { transaction: rawTransaction('0x9') };
  const result = await run();
  assert.equal(result.state, 'receipt_unavailable');
  assert.equal(result.blockNumber, '9');
  assert.equal(result.executionFeeWei, null);
});

test('null receipt + null transaction -> unknown', async () => {
  assert.equal((await run()).state, 'unknown');
});

test('JSON-RPC error on the receipt call -> lookup_failed, not unknown', async () => {
  script = { rpcError: 'eth_getTransactionReceipt' };
  assert.equal((await run()).state, 'lookup_failed');
});

test('JSON-RPC error on the transaction call -> lookup_failed, not unknown', async () => {
  script = { rpcError: 'eth_getTransactionByHash' };
  assert.equal((await run()).state, 'lookup_failed');
});

test('HTTP 500 from the node -> lookup_failed, and the URL is not in the response', async () => {
  script = { http500: true };
  const result = await run();
  assert.equal(result.state, 'lookup_failed');
  assert.equal(JSON.stringify(result).includes(url), false);
});

test('node on another chain (Sepolia id) -> lookup_failed', async () => {
  script = { chainId: '0xaa36a7', receipt: rawReceipt('0x1') };
  const result = await run();
  assert.equal(result.state, 'lookup_failed');
  assert.match(result.message, /chain ID/);
});
