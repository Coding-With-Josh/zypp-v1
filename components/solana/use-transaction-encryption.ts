import { PublicKey } from '@solana/web3.js';
import { useCallback, useRef } from 'react';
import { EncryptedData, KeyType, TransactionEncryptionService } from './transaction-encryption';

export interface UseTransactionEncryptionOptions {
  keyType?: KeyType;
  keyRotationInterval?: number;
  persistentKeyId?: string;
}

export function useTransactionEncryption(options: UseTransactionEncryptionOptions = {}) {
  // Keep service instance in a ref to persist across renders
  const serviceRef = useRef<TransactionEncryptionService | undefined>(undefined);

  // Initialize or get the encryption service
  const getService = useCallback(() => {
    if (!serviceRef.current) {
      serviceRef.current = new TransactionEncryptionService({
        defaultKeyType: options.keyType,
        keyRotationInterval: options.keyRotationInterval,
        persistentKeyId: options.persistentKeyId
      });
    }
    return serviceRef.current;
  }, [options.keyType, options.keyRotationInterval, options.persistentKeyId]);

  // Encrypt data for a recipient
  const encrypt = useCallback(async (
    data: any,
    recipientPublicKey: string | PublicKey,
    keyType?: KeyType
  ): Promise<EncryptedData> => {
    const service = getService();
    return service.encrypt(data, recipientPublicKey, keyType);
  }, [getService]);

  // Decrypt data from a sender
  const decrypt = useCallback(async (
    encrypted: EncryptedData,
    senderPublicKey: string | PublicKey
  ): Promise<any> => {
    const service = getService();
    return service.decrypt(encrypted, senderPublicKey);
  }, [getService]);

  // Get public key for current key type
  const getPublicKey = useCallback((keyType?: KeyType): string => {
    const service = getService();
    return service.getPublicKey(keyType);
  }, [getService]);

  // Derive shared secret with another party
  const deriveSharedKey = useCallback((
    publicKey: string | PublicKey,
    keyType?: KeyType
  ): Uint8Array => {
    const service = getService();
    return service.deriveSharedKey(publicKey, keyType);
  }, [getService]);

  return {
    encrypt,
    decrypt,
    getPublicKey,
    deriveSharedKey
  };
}