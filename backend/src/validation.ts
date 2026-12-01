import type { Hash } from 'viem';
import type { NetworkConfig, NetworkId } from './networks.ts';

// A transaction hash is 32 bytes: "0x" followed by 64 hexadecimal characters.
export const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;

/** Returns a user-facing explanation of what is wrong, or null if the hash is valid. */
export function describeHashProblem(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return 'Enter a transaction hash.';
  }
  if (!value.startsWith('0x')) {
    return 'A transaction hash starts with 0x.';
  }
  const digits = value.slice(2);
  if (!/^[0-9a-fA-F]*$/.test(digits)) {
    return 'A transaction hash only contains hexadecimal characters (0-9, a-f) after 0x.';
  }
  if (digits.length !== 64) {
    return `A transaction hash has 64 hexadecimal characters after 0x (this one has ${digits.length}).`;
  }
  return null;
}

export type ValidationResult =
  | { ok: true; network: NetworkConfig; hash: Hash }
  | { ok: false; network: NetworkConfig | null; message: string };

/**
 * Validates the body of POST /api/inspect before any RPC call.
 * The body is untrusted: only an allowlisted network id and a well-formed hash pass.
 */
export function validateInspectRequest(
  body: unknown,
  networks: Map<NetworkId, NetworkConfig>,
): ValidationResult {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, network: null, message: 'The request must be a JSON object with "network" and "hash".' };
  }
  const { network: networkId, hash } = body as Record<string, unknown>;

  const network = typeof networkId === 'string' ? networks.get(networkId as NetworkId) : undefined;
  if (!network) {
    const allowed = [...networks.keys()].join(', ');
    return { ok: false, network: null, message: `Unknown network. Allowed networks: ${allowed}.` };
  }

  const trimmed = typeof hash === 'string' ? hash.trim() : hash;
  const problem = describeHashProblem(trimmed);
  if (problem) {
    return { ok: false, network, message: problem };
  }

  return { ok: true, network, hash: (trimmed as string).toLowerCase() as Hash };
}
