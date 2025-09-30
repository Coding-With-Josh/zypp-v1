import { PublicKey, VersionedTransaction } from '@solana/web3.js';
import { useCallback, useRef } from 'react';
import { Asset } from './asset-types';
import { KeyType, TransactionEncryptionService } from './transaction-encryption';
import { TransactionEnvelope, TransactionEnvelopeStatus, createTransactionEnvelope } from './transaction-envelope';

export interface PackageTransactionOptions {
  transaction: VersionedTransaction;
  sender: PublicKey;
  recipient: PublicKey;
  asset: Asset;
  keyType?: KeyType;
  expiresIn?: number;
  metadata?: Record<string, any>;
}

export interface PackagedTransaction {
  id: string;
  envelope: TransactionEnvelope;
  status: TransactionEnvelopeStatus;
  publicKey: string;  // Encryption public key used
}

export class TransactionPackagingService {
  private encryptionService: TransactionEncryptionService;

  constructor() {
    this.encryptionService = new TransactionEncryptionService({
      defaultKeyType: KeyType.SESSION
    });
  }

  /**
   * Packages a transaction for secure transfer
   */
  public async packageTransaction(options: PackageTransactionOptions): Promise<PackagedTransaction> {
    const {
      transaction,
      sender,
      recipient,
      asset,
      keyType = KeyType.SESSION,
      expiresIn,
      metadata = {}
    } = options;

    try {
      // Get encryption public key
      const publicKey = this.encryptionService.getPublicKey(keyType);

      // Create the transaction envelope
      const envelope = await createTransactionEnvelope({
        transaction,
        sender,
        recipient,
        asset,
        expiresIn,
        metadata: {
          ...metadata,
          encryptionKey: publicKey // Include encryption key in metadata
        }
      });

      return {
        id: envelope.meta.id,
        envelope,
        status: envelope.meta.status,
        publicKey
      };
    } catch (error) {
      throw new Error(`Failed to package transaction: ${error}`);
    }
  }

  /**
   * Serializes a packaged transaction for transfer
   */
  public serializePackage(pkg: PackagedTransaction): string {
    try {
      return JSON.stringify(pkg);
    } catch (error) {
      throw new Error(`Failed to serialize transaction package: ${error}`);
    }
  }

  /**
   * Deserializes a received transaction package
   */
  public deserializePackage(data: string): PackagedTransaction {
    try {
      const pkg = JSON.parse(data);
      
      // Validate package structure
      if (!pkg.id || !pkg.envelope || !pkg.status || !pkg.publicKey) {
        throw new Error('Invalid package structure');
      }

      return pkg;
    } catch (error) {
      throw new Error(`Failed to deserialize transaction package: ${error}`);
    }
  }

  /**
   * Gets the encryption public key for the current session
   */
  public getPublicKey(keyType?: KeyType): string {
    return this.encryptionService.getPublicKey(keyType);
  }
}

/**
 * React hook for using the transaction packaging service
 */
export function useTransactionPackaging() {
  // Keep service instance in module scope
  const serviceRef = useRef<TransactionPackagingService | undefined>(undefined);

  // Initialize or get the service instance
  const getService = useCallback(() => {
    if (!serviceRef.current) {
      serviceRef.current = new TransactionPackagingService();
    }
    return serviceRef.current;
  }, []);

  // Package a transaction
  const packageTransaction = useCallback(
    async (options: PackageTransactionOptions) => {
      const service = getService();
      return service.packageTransaction(options);
    },
    [getService]
  );

  // Serialize a package
  const serializePackage = useCallback(
    (pkg: PackagedTransaction) => {
      const service = getService();
      return service.serializePackage(pkg);
    },
    [getService]
  );

  // Deserialize a package
  const deserializePackage = useCallback(
    (data: string) => {
      const service = getService();
      return service.deserializePackage(data);
    },
    [getService]
  );

  // Get public key
  const getPublicKey = useCallback(
    (keyType?: KeyType) => {
      const service = getService();
      return service.getPublicKey(keyType);
    },
    [getService]
  );

  return {
    packageTransaction,
    serializePackage,
    deserializePackage,
    getPublicKey,
  };
}