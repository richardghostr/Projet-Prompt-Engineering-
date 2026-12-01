import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeExecutionFee } from '../src/fees.ts';

const GWEI = 1_000_000_000n;

test('21 000 gas at 2 gwei costs 0.000042 ETH (guide acceptance check)', () => {
  assert.deepEqual(computeExecutionFee(21_000n, 2n * GWEI), {
    executionFeeWei: '42000000000000',
    executionFeeEth: '0.000042',
  });
});

test('CM4 example: 21 000 gas at 2.6 gwei costs 0.0000546 ETH', () => {
  assert.equal(computeExecutionFee(21_000n, 2_600_000_000n).executionFeeEth, '0.0000546');
});

test('large values stay exact (no floating point)', () => {
  // 30M gas at (10^15 + 1) wei = 3·10^22 + 3·10^7 wei: 23 digits, more than a
  // JS number can hold exactly (about 16), so a float would drop the final 3.
  const price = 1_000_000n * GWEI + 1n;
  const fee = computeExecutionFee(30_000_000n, price);
  assert.equal(fee.executionFeeWei, '30000000000000030000000');
  assert.equal(fee.executionFeeEth, '30000.00000000003');
  assert.notEqual(String(Number(fee.executionFeeWei)), fee.executionFeeWei);
});

test('a fee of one wei is shown exactly', () => {
  assert.equal(computeExecutionFee(1n, 1n).executionFeeEth, '0.000000000000000001');
});

test('zero gas price gives a zero fee', () => {
  assert.equal(computeExecutionFee(21_000n, 0n).executionFeeWei, '0');
});

test('negative or non-bigint inputs are rejected', () => {
  assert.throws(() => computeExecutionFee(-1n, GWEI), RangeError);
  assert.throws(() => computeExecutionFee(21_000 as unknown as bigint, GWEI), TypeError);
});
