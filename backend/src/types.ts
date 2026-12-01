// API contract between backend and frontend (validated in TD7).
// Any change here must be agreed by M1, M2 and M3.

export type InspectState =
  | 'pending'
  | 'confirmed_success'
  | 'confirmed_failure'
  | 'receipt_unavailable'
  | 'unknown'
  | 'lookup_failed'
  | 'invalid_input';

export const STATE_LABELS: Record<InspectState, string> = {
  pending: 'Pending',
  confirmed_success: 'Confirmed Success',
  confirmed_failure: 'Confirmed Failure',
  receipt_unavailable: 'Receipt unavailable',
  unknown: 'Unknown on this network',
  lookup_failed: 'Lookup failed',
  invalid_input: 'Invalid input',
};

/** Body of POST /api/inspect. Fields are unknown until validated. */
export interface InspectRequest {
  network: string;
  hash: string;
}

/** Network as exposed to the browser: never includes the RPC URL. */
export interface PublicNetwork {
  id: string;
  name: string;
  chainId: number;
}

/**
 * Response of POST /api/inspect. Same shape for every state;
 * fields that do not apply are null. All big integers are decimal strings.
 */
export interface InspectResponse {
  state: InspectState;
  label: string;
  network: PublicNetwork | null;
  hash: string | null;
  blockNumber: string | null;
  gasUsed: string | null;
  effectiveGasPriceWei: string | null;
  executionFeeWei: string | null;
  executionFeeEth: string | null;
  retryable: boolean;
  message: string;
}
