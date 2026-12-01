// Integration tests against a real local Anvil node.
// Start the node first:  anvil --chain-id 31337
// Then run:              npm run test:anvil
//
// Anvil's development accounts are unlocked, so transactions are sent with
// eth_sendTransaction: no private key appears in this file.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicClient, createTestClient, createWalletClient, http, keccak256, parseEther, toHex, type Hash } from 'viem';
import { foundry } from 'viem/chains';
import { inspect } from '../src/inspector.ts';
import { loadNetworks, toPublic } from '../src/networks.ts';
import { createReader } from '../src/rpc.ts';

const network = loadNetworks().get('anvil')!;
const reader = createReader(network);
const publicNetwork = toPublic(network);
const transport = http(network.rpcUrl);

const FROM = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'; // Anvil account (0)
const TO = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'; // Anvil account (1)
const REVERTER_INITCODE = '0x600580600b6000396000f360006000fd'; // runtime: PUSH1 0 PUSH1 0 REVERT

const wallet = createWalletClient({ account: FROM, chain: foundry, transport });
const testClient = createTestClient({ mode: 'anvil', chain: foundry, transport });
// Full viem client, only to prepare fixtures (the inspector uses `reader`).
const node = createPublicClient({ chain: foundry, transport });

function mined(hash: Hash) {
  return node.waitForTransactionReceipt({ hash, pollingInterval: 100, timeout: 10_000 });
}

before(async () => {
  const chainId = await reader.getChainId().catch(() => null);
  assert.equal(chainId, 31337, `Anvil must be running on ${network.rpcUrl} (anvil --chain-id 31337)`);
  await testClient.setAutomine(true);
});

after(async () => {
  await testClient.setAutomine(true);
});

test('A1 + A3: a 21 000-gas transfer at 2 gwei is Confirmed Success and costs 0.000042 ETH', async () => {
  const hash = await wallet.sendTransaction({ to: TO, value: parseEther('0.01'), type: 'legacy', gasPrice: 2_000_000_000n });
  const receipt = await mined(hash);

  const result = await inspect(reader, publicNetwork, hash);
  assert.equal(result.state, 'confirmed_success');
  assert.equal(result.blockNumber, receipt.blockNumber.toString());
  assert.equal(result.gasUsed, '21000');
  assert.equal(result.effectiveGasPriceWei, '2000000000');
  assert.equal(result.executionFeeEth, '0.000042');
});

test('A2: a reverted transaction is Confirmed Failure and still pays a non-zero fee', async () => {
  const deployHash = await wallet.sendTransaction({ data: REVERTER_INITCODE, to: null });
  const reverter = (await mined(deployHash)).contractAddress!;

  const hash = await wallet.sendTransaction({ to: reverter, gas: 100_000n });
  const receipt = await mined(hash);
  assert.equal(receipt.status, 'reverted');

  const result = await inspect(reader, publicNetwork, hash);
  assert.equal(result.state, 'confirmed_failure');
  assert.equal(result.gasUsed, receipt.gasUsed.toString());
  assert.equal(BigInt(result.executionFeeWei!), receipt.gasUsed * receipt.effectiveGasPrice);
  assert.ok(BigInt(result.executionFeeWei!) > 0n);
});

test('A4: a transaction that is not mined yet is Pending, then Confirmed Success after a block', async () => {
  await testClient.setAutomine(false);
  try {
    const hash = await wallet.sendTransaction({ to: TO, value: 1n });

    const pending = await inspect(reader, publicNetwork, hash);
    assert.equal(pending.state, 'pending');
    assert.equal(pending.executionFeeWei, null);

    await testClient.mine({ blocks: 1 });
    const confirmed = await inspect(reader, publicNetwork, hash);
    assert.equal(confirmed.state, 'confirmed_success');
  } finally {
    await testClient.setAutomine(true);
  }
});

test('A5: a well-formed hash that was never sent is Unknown on this network', async () => {
  const hash = keccak256(toHex('this transaction was never sent'));
  const result = await inspect(reader, publicNetwork, hash);
  assert.equal(result.state, 'unknown');
});

test('A7: an unreachable node gives Lookup failed, not Unknown', async () => {
  // Port 1 on localhost: nothing listens there, the connection is refused.
  const deadReader = createReader({ ...network, rpcUrl: 'http://127.0.0.1:1' });
  const result = await inspect(deadReader, publicNetwork, keccak256(toHex('any')));
  assert.equal(result.state, 'lookup_failed');
  assert.equal(result.retryable, true);
});
