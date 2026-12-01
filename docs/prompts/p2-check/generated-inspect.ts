// ---- Imports added by the team (the prompt asked for the function only) ----
import { TransactionNotFoundError, TransactionReceiptNotFoundError, type Hash } from 'viem';
import { MESSAGES, makeResponse, type ChainReader } from '../../../backend/src/inspector.ts';
import { computeExecutionFee } from '../../../backend/src/fees.ts';
import type { InspectResponse, PublicNetwork } from '../../../backend/src/types.ts';
// ---- Below: P2 chain step 2 output, pasted verbatim (ChatGPT) ----

export async function inspect(
  reader: ChainReader,
  network: PublicNetwork,
  hash: Hash
): Promise<InspectResponse> {
  const details = { network, hash };

  try {
    const chainId = await reader.getChainId();

    if (chainId !== network.chainId) {
      return makeResponse('lookup_failed', MESSAGES.wrong_chain, details);
    }
  } catch {
    return makeResponse('lookup_failed', MESSAGES.lookup_failed, details);
  }

  const processReceipt = (receipt: {
    status: 'success' | 'reverted';
    blockNumber: bigint;
    gasUsed: bigint;
    effectiveGasPrice: bigint;
  }): InspectResponse => {
    const state =
      receipt.status === 'success'
        ? 'confirmed_success'
        : 'confirmed_failure';

    try {
      const { executionFeeWei, executionFeeEth } = computeExecutionFee(
        receipt.gasUsed,
        receipt.effectiveGasPrice
      );

      return makeResponse(state, MESSAGES[state], {
        ...details,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed,
        effectiveGasPriceWei: receipt.effectiveGasPrice.toString(),
        executionFeeWei,
        executionFeeEth,
      });
    } catch {
      return makeResponse(state, MESSAGES[state], {
        ...details,
        blockNumber: receipt.blockNumber,
        gasUsed: null,
        effectiveGasPriceWei: null,
        executionFeeWei: null,
        executionFeeEth: null,
      });
    }
  };

  try {
    const receipt = await reader.getTransactionReceipt({ hash });
    return processReceipt(receipt);
  } catch (error) {
    if (
      !(error instanceof TransactionReceiptNotFoundError)
    ) {
      return makeResponse(
        'lookup_failed',
        MESSAGES.lookup_failed,
        details
      );
    }
  }

  let transaction;

  try {
    transaction = await reader.getTransaction({ hash });
  } catch (error) {
    if (error instanceof TransactionNotFoundError) {
      return makeResponse('unknown', MESSAGES.unknown, details);
    }

    return makeResponse('lookup_failed', MESSAGES.lookup_failed, details);
  }

  if (transaction.blockNumber === null) {
    return makeResponse('pending', MESSAGES.pending, details);
  }

  try {
    const receipt = await reader.getTransactionReceipt({ hash });
    return processReceipt(receipt);
  } catch (error) {
    if (error instanceof TransactionReceiptNotFoundError) {
      return makeResponse(
        'receipt_unavailable',
        MESSAGES.receipt_unavailable,
        {
          ...details,
          blockNumber: transaction.blockNumber,
        }
      );
    }

    return makeResponse('lookup_failed', MESSAGES.lookup_failed, details);
  }
}
