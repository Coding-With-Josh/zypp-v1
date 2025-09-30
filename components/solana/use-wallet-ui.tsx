import { Transaction, VersionedTransaction } from '@solana/web3.js';
import { useCallback } from 'react';
import { useMobileWalletAdapter } from './use-mobile-wallet-adapter';

export function useWalletUi() {
  const adapter = useMobileWalletAdapter();

  const signAndSendTransaction = useCallback(
    async (transaction: Transaction | VersionedTransaction) => {
      if (!adapter.connected) {
        throw new Error('Wallet not connected');
      }
      // Implementation will come in the transaction execution phase
      throw new Error('Not implemented');
    },
    [adapter]
  );

  const signMessage = useCallback(
    async (message: Uint8Array) => {
      if (!adapter.connected) {
        throw new Error('Wallet not connected');
      }
      // Implementation will come in the security model phase
      throw new Error('Not implemented');
    },
    [adapter]
  );

  return {
    publicKey: adapter.publicKey,
    account: adapter.publicKey, // Keep for backward compatibility
    connecting: adapter.connecting,
    connected: adapter.connected,
    connect: adapter.connect,
    disconnect: adapter.disconnect,
    signAndSendTransaction,
    signMessage,
    capabilities: adapter.capabilities,
  };
}
