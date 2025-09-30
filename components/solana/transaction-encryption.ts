import { PublicKey } from '@solana/web3.js';
import { box, randomBytes } from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';

/**
 * Key types supported by the encryption service
 */
export enum KeyType {
  EPHEMERAL = 'ephemeral',  // Short-lived keys for one-time use
  SESSION = 'session',      // Keys that last for the duration of a session
  PERSISTENT = 'persistent' // Long-term keys stored securely
}

/**
 * Interface for encrypted data
 */
export interface EncryptedData {
  cipher: string;   // Base64 encoded encrypted data
  nonce: string;    // Base64 encoded nonce
  keyType: KeyType; // Type of key used for encryption
}

/**
 * Configuration for the encryption service
 */
export interface EncryptionConfig {
  defaultKeyType?: KeyType;
  keyRotationInterval?: number; // In milliseconds
  persistentKeyId?: string;     // Identifier for persistent keys
}

export class TransactionEncryptionService {
  private ephemeralKeyPair: { publicKey: Uint8Array; secretKey: Uint8Array };
  private sessionKeyPair: { publicKey: Uint8Array; secretKey: Uint8Array };
  private sessionStartTime: number;
  private config: Required<EncryptionConfig>;

  constructor(config: EncryptionConfig = {}) {
    // Set default configuration
    this.config = {
      defaultKeyType: config.defaultKeyType || KeyType.SESSION,
      keyRotationInterval: config.keyRotationInterval || 24 * 60 * 60 * 1000, // 24 hours
      persistentKeyId: config.persistentKeyId || 'default'
    };

    // Generate initial key pairs
    this.ephemeralKeyPair = box.keyPair();
    this.sessionKeyPair = box.keyPair();
    this.sessionStartTime = Date.now();
  }

  /**
   * Encrypts data for a specific recipient
   */
  public async encrypt(
    data: any,
    recipientPublicKey: string | PublicKey,
    keyType: KeyType = this.config.defaultKeyType
  ): Promise<EncryptedData> {
    try {
      // Convert data to string if it's not already
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);
      const dataBytes = decodeUTF8(dataString);

      // Convert recipient public key to proper format
      const recipientKey = typeof recipientPublicKey === 'string' 
        ? decodeBase64(recipientPublicKey)
        : recipientPublicKey.toBytes();

      // Generate nonce
      const nonce = randomBytes(box.nonceLength);

      // Get the appropriate key pair
      const keyPair = this.getKeyPair(keyType);

      // Encrypt the data
      const encryptedBytes = box(
        dataBytes,
        nonce,
        recipientKey,
        keyPair.secretKey
      );

      return {
        cipher: encodeBase64(encryptedBytes),
        nonce: encodeBase64(nonce),
        keyType
      };
    } catch (error) {
      throw new Error(`Encryption failed: ${error}`);
    }
  }

  /**
   * Decrypts data from a specific sender
   */
  public async decrypt(
    encrypted: EncryptedData,
    senderPublicKey: string | PublicKey
  ): Promise<any> {
    try {
      // Convert sender public key to proper format
      const senderKey = typeof senderPublicKey === 'string'
        ? decodeBase64(senderPublicKey)
        : senderPublicKey.toBytes();

      // Decode the encrypted data and nonce
      const encryptedBytes = decodeBase64(encrypted.cipher);
      const nonce = decodeBase64(encrypted.nonce);

      // Get the appropriate key pair
      const keyPair = this.getKeyPair(encrypted.keyType);

      // Decrypt the data
      const decryptedBytes = box.open(
        encryptedBytes,
        nonce,
        senderKey,
        keyPair.secretKey
      );

      if (!decryptedBytes) {
        throw new Error('Decryption failed');
      }

      // Convert decrypted bytes back to string
      const decryptedString = encodeUTF8(decryptedBytes);

      // Try to parse as JSON, return as string if parsing fails
      try {
        return JSON.parse(decryptedString);
      } catch {
        return decryptedString;
      }
    } catch (error) {
      throw new Error(`Decryption failed: ${error}`);
    }
  }

  /**
   * Gets the public key for a specific key type
   */
  public getPublicKey(keyType: KeyType = this.config.defaultKeyType): string {
    const keyPair = this.getKeyPair(keyType);
    return encodeBase64(keyPair.publicKey);
  }

  /**
   * Rotates the session keys if they've expired
   */
  private rotateSessionKeysIfNeeded(): void {
    const now = Date.now();
    if (now - this.sessionStartTime >= this.config.keyRotationInterval) {
      this.sessionKeyPair = box.keyPair();
      this.sessionStartTime = now;
    }
  }

  /**
   * Gets the appropriate key pair based on key type
   */
  private getKeyPair(keyType: KeyType) {
    switch (keyType) {
      case KeyType.EPHEMERAL:
        // Generate new ephemeral keys each time
        this.ephemeralKeyPair = box.keyPair();
        return this.ephemeralKeyPair;

      case KeyType.SESSION:
        // Check if session keys need rotation
        this.rotateSessionKeysIfNeeded();
        return this.sessionKeyPair;

      case KeyType.PERSISTENT:
        // TODO: Implement secure storage and retrieval of persistent keys
        throw new Error('Persistent keys not yet implemented');

      default:
        throw new Error(`Invalid key type: ${keyType}`);
    }
  }

  /**
   * Derives a shared secret key from a public key
   */
  public deriveSharedKey(publicKey: string | PublicKey, keyType: KeyType = KeyType.SESSION): Uint8Array {
    const theirKey = typeof publicKey === 'string' 
      ? decodeBase64(publicKey)
      : publicKey.toBytes();
    
    const keyPair = this.getKeyPair(keyType);
    return box.before(theirKey, keyPair.secretKey);
  }
}