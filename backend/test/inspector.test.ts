import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Hash } from 'viem';
import { inspect } from '../src/inspector.ts';
import { fakeReader, SECRET_RPC_URL } from './fake-reader.ts';

const ANVIL = { id: 'anvil', name: 'Anvil (local)', chainId: 31337 };
const HASH = ('0x' + '12'.repeat(32)) as Hash;
const GWEI = 1_000_000_000n;

test('receipt with status success -> confirmed_success with block and fee', async () => {
  const reader = fakeReader({
    receipt: { status: 'success', blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: 2n * GWEI },
  });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'confirmed_success');
  assert.equal(result.label, 'Confirmed Success');
  assert.equal(result.blockNumber, '3');
  assert.equal(result.executionFeeWei, '42000000000000');
  assert.equal(result.executionFeeEth, '0.000042');
  assert.equal(result.retryable, false);
  assert.deepEqual(reader.calls, ['getChainId', 'getTransactionReceipt']);
});

test('receipt with status reverted -> confirmed_failure, and the fee is NOT zero', async () => {
  const reader = fakeReader({
    receipt: { status: 'reverted', blockNumber: 5n, gasUsed: 21_070n, effectiveGasPrice: 1_875_000_000n },
  });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'confirmed_failure');
  assert.equal(result.blockNumber, '5');
  assert.equal(result.executionFeeWei, '39506250000000');
  assert.notEqual(result.executionFeeWei, '0');
});

test('no receipt, transaction without block -> pending, no fee', async () => {
  const reader = fakeReader({ transaction: { blockNumber: null } });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'pending');
  assert.equal(result.retryable, true);
  assert.equal(result.executionFeeWei, null);
  assert.equal(result.blockNumber, null);
});

test('no receipt, transaction in a block -> receipt_unavailable, no invented status or fee', async () => {
  const reader = fakeReader({ transaction: { blockNumber: 7n } });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'receipt_unavailable');
  assert.equal(result.blockNumber, '7');
  assert.equal(result.retryable, true);
  assert.equal(result.executionFeeWei, null);
  assert.equal(result.gasUsed, null);
});

test('receipt_unavailable is only returned after the receipt was checked a second time', async () => {
  const reader = fakeReader({ transaction: { blockNumber: 7n } });
  await inspect(reader, ANVIL, HASH);
  assert.deepEqual(reader.calls, ['getChainId', 'getTransactionReceipt', 'getTransaction', 'getTransactionReceipt']);
});

test('race: mined between the receipt call and the transaction call -> confirmed, not receipt_unavailable', async () => {
  const reader = fakeReader({
    receipt: ['not_found', { status: 'success', blockNumber: 8n, gasUsed: 21_000n, effectiveGasPrice: 2n * GWEI }],
    transaction: { blockNumber: 8n },
  });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'confirmed_success');
  assert.equal(result.blockNumber, '8');
  assert.equal(result.executionFeeEth, '0.000042');
});

test('race: the second receipt call fails -> lookup_failed, not receipt_unavailable', async () => {
  const reader = fakeReader({ receipt: ['not_found', 'network_error'], transaction: { blockNumber: 8n } });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
});

test('neither receipt nor transaction -> unknown', async () => {
  const reader = fakeReader({});
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'unknown');
  assert.equal(result.label, 'Unknown on this network');
  assert.deepEqual(reader.calls, ['getChainId', 'getTransactionReceipt', 'getTransaction']);
});

test('node unreachable -> lookup_failed, retryable, and not mistaken for unknown', async () => {
  const result = await inspect(fakeReader({ chainId: 'network_error' }), ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
  assert.equal(result.retryable, true);
});

test('node fails during the receipt call -> lookup_failed', async () => {
  const result = await inspect(fakeReader({ receipt: 'network_error' }), ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
});

test('node fails during the transaction call -> lookup_failed, not unknown', async () => {
  const result = await inspect(fakeReader({ transaction: 'network_error' }), ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
});

test('node on the wrong chain -> lookup_failed before reading the transaction', async () => {
  const reader = fakeReader({ chainId: 1 });
  const result = await inspect(reader, ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
  assert.match(result.message, /chain ID/);
  assert.deepEqual(reader.calls, ['getChainId']);
});

test('a receipt with an unexpected status is not guessed -> lookup_failed', async () => {
  const receipt = { status: 'weird', blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: GWEI };
  const result = await inspect(fakeReader({ receipt: receipt as never }), ANVIL, HASH);
  assert.equal(result.state, 'lookup_failed');
});

test('a receipt without effectiveGasPrice keeps its state but shows no fee (rule from P2-V2)', async () => {
  const receipt = { status: 'reverted', blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: undefined };
  const result = await inspect(fakeReader({ receipt: receipt as never }), ANVIL, HASH);
  assert.equal(result.state, 'confirmed_failure');
  assert.equal(result.blockNumber, '3');
  assert.equal(result.gasUsed, '21000');
  assert.equal(result.effectiveGasPriceWei, null);
  assert.equal(result.executionFeeWei, null);
  assert.equal(result.executionFeeEth, null);
  assert.match(result.message, /fee/);
});

test('the RPC URL from a viem error never appears in the response', async () => {
  const logged: string[] = [];
  const result = await inspect(fakeReader({ receipt: 'network_error' }), ANVIL, HASH, (step) => logged.push(step));
  assert.equal(JSON.stringify(result).includes('SECRET_API_KEY'), false);
  assert.equal(JSON.stringify(result).includes(SECRET_RPC_URL), false);
  assert.deepEqual(logged, ['getTransactionReceipt']);
});

test('every response has the same keys and big numbers are strings', async () => {
  const keys = [
    'state', 'label', 'network', 'hash', 'blockNumber', 'gasUsed', 'effectiveGasPriceWei',
    'executionFeeWei', 'executionFeeEth', 'retryable', 'message',
  ];
  const success = await inspect(
    fakeReader({ receipt: { status: 'success', blockNumber: 3n, gasUsed: 21_000n, effectiveGasPrice: GWEI } }),
    ANVIL,
    HASH,
  );
  const unknown = await inspect(fakeReader({}), ANVIL, HASH);
  for (const result of [success, unknown]) {
    assert.deepEqual(Object.keys(result), keys);
    assert.doesNotThrow(() => JSON.stringify(result));
  }
  assert.equal(typeof success.gasUsed, 'string');
});
