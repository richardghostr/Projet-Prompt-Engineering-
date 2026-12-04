import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/server.ts';
import { loadNetworks, type NetworkId } from '../src/networks.ts';
import type { ChainReader } from '../src/inspector.ts';
import { fakeReader, type FakeReader } from './fake-reader.ts';

const VALID = '0x' + 'ab'.repeat(32);
let server: Server;
let base: string;
let anvilReader: FakeReader;

before(async () => {
  anvilReader = fakeReader({
    receipt: { status: 'success', blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: 2_000_000_000n },
  });
  const networks = loadNetworks({ SEPOLIA_RPC_URL: 'https://sepolia.example/v3/SECRET_API_KEY' });
  const readers = new Map<NetworkId, ChainReader>([
    ['anvil', anvilReader],
    ['sepolia', fakeReader({ chainId: 'network_error' })],
  ]);
  // Limits are tested in rate-limit.test.ts; here they must not interfere.
  server = createApp({ networks, readers, limits: { perWindow: 1000, maxConcurrent: 1000 } });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => new Promise<void>((done) => server.close(() => done())));

function post(body: unknown, contentType = 'application/json') {
  return fetch(`${base}/api/inspect`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('POST /api/inspect returns 200 and the classified transaction', async () => {
  const res = await post({ network: 'anvil', hash: VALID });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.state, 'confirmed_success');
  assert.equal(body.executionFeeEth, '0.000042');
  assert.deepEqual(body.network, { id: 'anvil', name: 'Anvil (local)', chainId: 31337 });
});

test('0x1234 returns 400 invalid_input and makes no RPC call', async () => {
  const before = anvilReader.calls.length;
  const res = await post({ network: 'anvil', hash: '0x1234' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.state, 'invalid_input');
  assert.equal(anvilReader.calls.length, before);
});

test('unknown network returns 400 invalid_input', async () => {
  const res = await post({ network: 'mainnet', hash: VALID });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).state, 'invalid_input');
});

test('node down returns 503 lookup_failed without leaking the RPC URL', async () => {
  const res = await post({ network: 'sepolia', hash: VALID });
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.equal(JSON.parse(text).state, 'lookup_failed');
  assert.equal(text.includes('SECRET_API_KEY'), false);
});

test('malformed JSON, wrong content type and oversized body are rejected', async () => {
  assert.equal((await post('{not json')).status, 400);
  assert.equal((await post({ network: 'anvil', hash: VALID }, 'text/plain')).status, 400);
  assert.equal((await post({ network: 'anvil', hash: 'x'.repeat(10_000) })).status, 400);
});

test('GET /api/networks lists networks without RPC URLs', async () => {
  const res = await fetch(`${base}/api/networks`);
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(text.includes('rpcUrl'), false);
  assert.equal(text.includes('SECRET_API_KEY'), false);
  assert.deepEqual(JSON.parse(text).map((n: { id: string }) => n.id), ['anvil', 'sepolia']);
});

test('frontend files are served, other paths are not', async () => {
  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type') ?? '', /text\/html/);
  assert.equal((await fetch(`${base}/app.js`)).status, 200);
  const icon = await fetch(`${base}/favicon.svg`);
  assert.equal(icon.status, 200);
  assert.match(icon.headers.get('content-type') ?? '', /image\/svg\+xml/);
  const inspectorPage = await fetch(`${base}/inspector`);
  assert.equal(inspectorPage.status, 200);
  assert.match(inspectorPage.headers.get('content-type') ?? '', /text\/html/);
  const mock = await fetch(`${base}/mocks/pending.json`);
  assert.equal(mock.status, 200);
  assert.equal((await mock.json()).state, 'pending');
  assert.equal((await fetch(`${base}/mocks/../../package.json`)).status, 404);
  assert.equal((await fetch(`${base}/mocks/other.json`)).status, 404);
  assert.equal((await fetch(`${base}/../package.json`)).status, 404);
  assert.equal((await fetch(`${base}/.env`)).status, 404);
  assert.equal((await fetch(`${base}/api/inspect`)).status, 405);
});
