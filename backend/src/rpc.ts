import { createPublicClient, http } from 'viem';
import type { ChainReader } from './inspector.ts';
import type { NetworkConfig, NetworkId } from './networks.ts';

// Short timeout and no automatic retry: if the node is down, the user should
// see "Lookup failed" quickly and decide to retry themselves.
const RPC_TIMEOUT_MS = 5_000;

export function createReader(network: NetworkConfig): ChainReader {
  return createPublicClient({
    transport: http(network.rpcUrl, { timeout: RPC_TIMEOUT_MS, retryCount: 0 }),
  });
}

export function createReaders(networks: Map<NetworkId, NetworkConfig>): Map<NetworkId, ChainReader> {
  const readers = new Map<NetworkId, ChainReader>();
  for (const [id, network] of networks) {
    readers.set(id, createReader(network));
  }
  return readers;
}
