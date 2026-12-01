import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadNetworks, toPublic } from '../src/networks.ts';

test('anvil is always available with chain ID 31337', () => {
  const anvil = loadNetworks({}).get('anvil');
  assert.equal(anvil?.chainId, 31337);
  assert.equal(anvil?.rpcUrl, 'http://127.0.0.1:8545');
});

test('sepolia is disabled when no RPC URL is configured', () => {
  assert.equal(loadNetworks({}).has('sepolia'), false);
});

test('public view of a network never contains the RPC URL', () => {
  const secretUrl = 'https://sepolia.example/v3/SECRET_KEY';
  const sepolia = loadNetworks({ SEPOLIA_RPC_URL: secretUrl }).get('sepolia');
  assert.ok(sepolia);
  const json = JSON.stringify(toPublic(sepolia));
  assert.equal(json.includes('SECRET_KEY'), false);
  assert.deepEqual(toPublic(sepolia), { id: 'sepolia', name: 'Ethereum Sepolia', chainId: 11155111 });
});
