// P3 fix: limits on POST /api/inspect (see docs/prompts/P3.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../src/server.ts';
import { loadNetworks, type NetworkId } from '../src/networks.ts';
import type { ChainReader } from '../src/inspector.ts';
import { createRateLimiter, DEFAULT_LIMITS, loadLimits } from '../src/rate-limit.ts';
import { fakeReader } from './fake-reader.ts';

const VALID = '0x' + 'ab'.repeat(32);
const SUCCESS = { receipt: { status: 'success' as const, blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: 2_000_000_000n } };

// ---------- the limiter alone ----------

test('a client gets perWindow requests, then is refused with a Retry-After', () => {
  let time = 0;
  const limiter = createRateLimiter({ perWindow: 3, windowMs: 60_000, maxConcurrent: 5 }, () => time);
  assert.deepEqual([1, 2, 3].map(() => limiter.check('1.2.3.4').allowed), [true, true, true]);
  time = 15_000;
  assert.deepEqual(limiter.check('1.2.3.4'), { allowed: false, retryAfterSeconds: 45 });
});

test('the window resets after windowMs', () => {
  let time = 0;
  const limiter = createRateLimiter({ perWindow: 1, windowMs: 60_000, maxConcurrent: 5 }, () => time);
  assert.equal(limiter.check('a').allowed, true);
  assert.equal(limiter.check('a').allowed, false);
  time = 60_000;
  assert.equal(limiter.check('a').allowed, true);
});

test('clients are counted separately', () => {
  const limiter = createRateLimiter({ perWindow: 1, windowMs: 60_000, maxConcurrent: 5 }, () => 0);
  assert.equal(limiter.check('a').allowed, true);
  assert.equal(limiter.check('b').allowed, true);
  assert.equal(limiter.check('a').allowed, false);
});

test('limits come from the environment, invalid values fall back to the defaults', () => {
  assert.deepEqual(loadLimits({}), DEFAULT_LIMITS);
  assert.equal(loadLimits({ RATE_LIMIT_PER_MINUTE: '30' }).perWindow, 30);
  assert.equal(loadLimits({ RATE_LIMIT_PER_MINUTE: '-5', MAX_CONCURRENT_INSPECTIONS: 'abc' }).perWindow, DEFAULT_LIMITS.perWindow);
  assert.equal(loadLimits({ MAX_CONCURRENT_INSPECTIONS: 'abc' }).maxConcurrent, DEFAULT_LIMITS.maxConcurrent);
});

// ---------- through the HTTP API ----------

async function start(reader: ChainReader, limits: { perWindow?: number; maxConcurrent?: number }, now?: () => number) {
  const server: Server = createApp({
    networks: loadNetworks({}),
    readers: new Map<NetworkId, ChainReader>([['anvil', reader]]),
    limits,
    now,
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/inspect`;
  const post = () =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ network: 'anvil', hash: VALID }) });
  return { server, post, close: () => new Promise<void>((done) => server.close(() => done())) };
}

test('over the limit: HTTP 429, Retry-After, and no RPC call reaches the node', async () => {
  let time = 0;
  const reader = fakeReader(SUCCESS);
  const app = await start(reader, { perWindow: 3 }, () => time);
  try {
    for (let i = 0; i < 3; i++) assert.equal((await app.post()).status, 200);
    const callsBefore = reader.calls.length;

    const refused = await app.post();
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get('retry-after'), '60');
    const body = await refused.json();
    assert.equal(body.state, 'lookup_failed');
    assert.equal(body.retryable, true);
    assert.match(body.message, /Too many requests/);
    assert.equal(reader.calls.length, callsBefore, 'a refused request must not call the node');

    time = 60_000; // next window
    assert.equal((await app.post()).status, 200);
  } finally {
    await app.close();
  }
});

test('over the concurrency limit: HTTP 503 busy while an inspection is running', async () => {
  let release!: () => void;
  const gate = new Promise<void>((done) => (release = done));
  const base = fakeReader(SUCCESS);
  const slowReader: ChainReader = { ...base, getChainId: async () => { await gate; return base.getChainId(); } };

  const app = await start(slowReader, { perWindow: 100, maxConcurrent: 1 });
  try {
    const first = app.post(); // stays inside the node call until release()
    await new Promise((done) => setTimeout(done, 50));

    const second = await app.post();
    assert.equal(second.status, 503);
    assert.match((await second.json()).message, /busy/);

    release();
    assert.equal((await first).status, 200);
    assert.equal((await app.post()).status, 200, 'the slot is free again');
  } finally {
    await app.close();
  }
});
