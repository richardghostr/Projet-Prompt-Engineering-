import { BaseError, TransactionNotFoundError, TransactionReceiptNotFoundError, type Hash } from 'viem';
import { computeExecutionFee } from './fees.ts';
import { STATE_LABELS, type InspectResponse, type InspectState, type PublicNetwork } from './types.ts';

// The three node calls the inspector needs. A viem PublicClient satisfies this
// interface; tests pass a fake object instead, so every state can be tested
// without a running node (including "receipt unavailable").
export interface ReceiptLike {
  status: 'success' | 'reverted';
  blockNumber: bigint;
  gasUsed: bigint;
  effectiveGasPrice: bigint;
}

export interface TransactionLike {
  blockNumber: bigint | null;
}

export interface ChainReader {
  getChainId(): Promise<number>;
  getTransactionReceipt(args: { hash: Hash }): Promise<ReceiptLike>;
  getTransaction(args: { hash: Hash }): Promise<TransactionLike>;
}

export type ErrorLogger = (step: string, error: unknown) => void;

// Fixed messages only: errors raised by viem are never forwarded to the client,
// because they can contain the RPC URL (and a provider API key inside it).
export const MESSAGES = {
  pending: 'Transaction known by the node but not yet included in a block. Refresh later.',
  confirmed_success: 'Transaction included and executed successfully.',
  confirmed_failure: 'Transaction included but execution reverted. The gas used was still paid.',
  receipt_unavailable: 'Transaction is in a block but its receipt is not available yet. Retry.',
  unknown: 'Neither a receipt nor a transaction was found. Check the hash and the selected network.',
  lookup_failed: 'The node could not be reached or gave an unexpected answer. Retry.',
  wrong_chain: 'The node answered with an unexpected chain ID. Check the server configuration, then retry.',
  fee_unavailable: 'The node did not return the gas data needed to compute the fee.',
} as const;

const RETRYABLE: Record<InspectState, boolean> = {
  pending: true,
  confirmed_success: false,
  confirmed_failure: false,
  receipt_unavailable: true,
  unknown: false,
  lookup_failed: true,
  invalid_input: false,
};

type Details = Partial<
  Pick<
    InspectResponse,
    'network' | 'hash' | 'blockNumber' | 'gasUsed' | 'effectiveGasPriceWei' | 'executionFeeWei' | 'executionFeeEth'
  >
>;

/** Builds a response with the agreed shape: fields that do not apply are null. */
export function makeResponse(state: InspectState, message: string, details: Details = {}): InspectResponse {
  return {
    state,
    label: STATE_LABELS[state],
    network: details.network ?? null,
    hash: details.hash ?? null,
    blockNumber: details.blockNumber ?? null,
    gasUsed: details.gasUsed ?? null,
    effectiveGasPriceWei: details.effectiveGasPriceWei ?? null,
    executionFeeWei: details.executionFeeWei ?? null,
    executionFeeEth: details.executionFeeEth ?? null,
    retryable: RETRYABLE[state],
    message,
  };
}

function hasCause(error: unknown, type: abstract new (...args: never[]) => Error): boolean {
  if (error instanceof type) return true;
  return error instanceof BaseError && error.walk((e) => e instanceof type) !== null;
}

/**
 * Classifies a transaction following docs/decision-table.md.
 * The hash and network must already be validated (see validation.ts).
 */
export async function inspect(
  reader: ChainReader,
  network: PublicNetwork,
  hash: Hash,
  log: ErrorLogger = () => {},
): Promise<InspectResponse> {
  const id = { network, hash };
  const lookupFailed = (step: string, error: unknown) => {
    log(step, error);
    return makeResponse('lookup_failed', MESSAGES.lookup_failed, id);
  };

  // 1. Make sure we are talking to the network the user selected.
  try {
    const chainId = await reader.getChainId();
    if (chainId !== network.chainId) {
      return makeResponse('lookup_failed', MESSAGES.wrong_chain, id);
    }
  } catch (error) {
    return lookupFailed('getChainId', error);
  }

  // Reads the receipt: a ReceiptLike, null if the node has none, or an error response.
  const readReceipt = async (step: string): Promise<ReceiptLike | null | InspectResponse> => {
    try {
      return await reader.getTransactionReceipt({ hash });
    } catch (error) {
      return hasCause(error, TransactionReceiptNotFoundError) ? null : lookupFailed(step, error);
    }
  };

  const fromReceipt = (receipt: ReceiptLike): InspectResponse => {
    const state: InspectState | null =
      receipt.status === 'success' ? 'confirmed_success' : receipt.status === 'reverted' ? 'confirmed_failure' : null;
    if (!state) {
      return lookupFailed('receipt.status', new Error(`Unexpected receipt status: ${String(receipt.status)}`));
    }
    const blockNumber = receipt.blockNumber.toString();
    try {
      // A reverted transaction still pays for the gas it used: same formula.
      const fee = computeExecutionFee(receipt.gasUsed, receipt.effectiveGasPrice);
      return makeResponse(state, MESSAGES[state], {
        ...id,
        blockNumber,
        gasUsed: receipt.gasUsed.toString(),
        effectiveGasPriceWei: receipt.effectiveGasPrice.toString(),
        ...fee,
      });
    } catch (error) {
      // Rule adopted from P2-V2: the status is still reliable, but without
      // gasUsed / effectiveGasPrice no fee is computed (and none is invented).
      log('computeExecutionFee', error);
      return makeResponse(state, `${MESSAGES[state]} ${MESSAGES.fee_unavailable}`, {
        ...id,
        blockNumber,
        gasUsed: typeof receipt.gasUsed === 'bigint' ? receipt.gasUsed.toString() : null,
      });
    }
  };

  const isResponse = (value: ReceiptLike | InspectResponse): value is InspectResponse => 'state' in value;

  // 2. A receipt means the transaction was executed in a block.
  const receipt = await readReceipt('getTransactionReceipt');
  if (receipt) return isResponse(receipt) ? receipt : fromReceipt(receipt);

  // 3. No receipt: is the transaction known at all?
  let transaction: TransactionLike;
  try {
    transaction = await reader.getTransaction({ hash });
  } catch (error) {
    if (hasCause(error, TransactionNotFoundError)) {
      return makeResponse('unknown', MESSAGES.unknown, id);
    }
    return lookupFailed('getTransaction', error);
  }

  if (transaction.blockNumber === null) {
    return makeResponse('pending', MESSAGES.pending, id);
  }

  // 4. The transaction is in a block. It may have been mined between step 2
  // and step 3, so read the receipt once more before saying it is missing.
  const recheck = await readReceipt('getTransactionReceipt (recheck)');
  if (recheck) return isResponse(recheck) ? recheck : fromReceipt(recheck);

  // Known and in a block, but still no receipt: never invent a status or a fee.
  return makeResponse('receipt_unavailable', MESSAGES.receipt_unavailable, {
    ...id,
    blockNumber: transaction.blockNumber.toString(),
  });
}
