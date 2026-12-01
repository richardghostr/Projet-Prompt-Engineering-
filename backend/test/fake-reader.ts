import { HttpRequestError, TransactionNotFoundError, TransactionReceiptNotFoundError, type Hash } from 'viem';
import type { ChainReader, ReceiptLike, TransactionLike } from '../src/inspector.ts';

// A fake node: each answer is either a value or the name of an error to throw.
type Answer<T> = T | 'not_found' | 'network_error';

export interface FakeNode {
  chainId?: Answer<number>;
  /** One answer for every call, or a list consumed call after call (last one repeats). */
  receipt?: Answer<ReceiptLike> | Answer<ReceiptLike>[];
  transaction?: Answer<TransactionLike>;
}

export interface FakeReader extends ChainReader {
  calls: string[];
}

// Mimics the error viem raises when the HTTP request to the node fails.
// Its message contains the RPC URL, like the real one does.
export const SECRET_RPC_URL = 'https://sepolia.example/v3/SECRET_API_KEY';

function networkError(): Error {
  return new HttpRequestError({ url: SECRET_RPC_URL, details: 'fetch failed' });
}

export function fakeReader(node: FakeNode): FakeReader {
  const calls: string[] = [];
  const receipts = Array.isArray(node.receipt) ? [...node.receipt] : [node.receipt];
  const nextReceipt = () => (receipts.length > 1 ? receipts.shift() : receipts[0]);
  return {
    calls,
    async getChainId() {
      calls.push('getChainId');
      const answer = node.chainId ?? 31337;
      if (answer === 'network_error' || answer === 'not_found') throw networkError();
      return answer;
    },
    async getTransactionReceipt({ hash }: { hash: Hash }) {
      calls.push('getTransactionReceipt');
      const answer = nextReceipt() ?? 'not_found';
      if (answer === 'not_found') throw new TransactionReceiptNotFoundError({ hash });
      if (answer === 'network_error') throw networkError();
      return answer;
    },
    async getTransaction({ hash }: { hash: Hash }) {
      calls.push('getTransaction');
      const answer = node.transaction ?? 'not_found';
      if (answer === 'not_found') throw new TransactionNotFoundError({ hash });
      if (answer === 'network_error') throw networkError();
      return answer;
    },
  };
}
