import { formatEther } from 'viem';

export interface ExecutionFee {
  executionFeeWei: string;
  executionFeeEth: string;
}

/**
 * executionFeeWei = gasUsed * effectiveGasPrice, then / 10^18 for ETH.
 * Everything stays in BigInt: no JavaScript number is involved, so no rounding.
 * formatEther divides by 10^18 using BigInt and string formatting.
 */
export function computeExecutionFee(gasUsed: bigint, effectiveGasPrice: bigint): ExecutionFee {
  if (typeof gasUsed !== 'bigint' || typeof effectiveGasPrice !== 'bigint') {
    throw new TypeError('gasUsed and effectiveGasPrice must be bigint values');
  }
  if (gasUsed < 0n || effectiveGasPrice < 0n) {
    throw new RangeError('gasUsed and effectiveGasPrice cannot be negative');
  }
  const feeWei = gasUsed * effectiveGasPrice;
  return { executionFeeWei: feeWei.toString(), executionFeeEth: formatEther(feeWei) };
}
