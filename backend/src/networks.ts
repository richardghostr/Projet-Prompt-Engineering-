import type { PublicNetwork } from './types.ts';

// Allowlist of networks. The client only ever sends an id ("anvil" or
// "sepolia"); it can never make the server call an arbitrary URL.

export type NetworkId = 'anvil' | 'sepolia';

export interface NetworkConfig extends PublicNetwork {
  id: NetworkId;
  rpcUrl: string;
}

export function loadNetworks(env: NodeJS.ProcessEnv = process.env): Map<NetworkId, NetworkConfig> {
  const networks = new Map<NetworkId, NetworkConfig>();

  networks.set('anvil', {
    id: 'anvil',
    name: 'Anvil (local)',
    chainId: 31337,
    rpcUrl: env.ANVIL_RPC_URL || 'http://127.0.0.1:8545',
  });

  // Sepolia is optional: only enabled when an RPC URL is configured.
  if (env.SEPOLIA_RPC_URL) {
    networks.set('sepolia', {
      id: 'sepolia',
      name: 'Ethereum Sepolia',
      chainId: 11155111,
      rpcUrl: env.SEPOLIA_RPC_URL,
    });
  }

  return networks;
}

/** Strip the RPC URL before anything is sent to the browser. */
export function toPublic({ id, name, chainId }: NetworkConfig): PublicNetwork {
  return { id, name, chainId };
}
