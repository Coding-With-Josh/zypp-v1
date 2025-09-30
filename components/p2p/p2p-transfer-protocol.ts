import { createHash } from 'crypto';
import { box, randomBytes } from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';

export interface TransferEnvelope {
  version: number;
  timestamp: number;
  type: 'TRANSACTION' | 'METADATA' | 'PING';
  senderPublicKey: string;
  recipientPublicKey: string;
  payload: string; // Base64 encoded encrypted data
  checksum: string;
}

export interface TransferPayload {
  id: string;
  data: any;
  metadata?: Record<string, any>;
}

export class P2PTransferProtocol {
  private ephemeralKeyPair: { publicKey: Uint8Array; secretKey: Uint8Array };

  constructor() {
    // Generate ephemeral keypair for this session
    this.ephemeralKeyPair = box.keyPair();
  }

  // Get the public key for sharing with peers
  public getPublicKey(): string {
    return encodeBase64(this.ephemeralKeyPair.publicKey);
  }

  // Create a secure envelope for data transfer
  public async createEnvelope(
    data: any,
    recipientPublicKey: string,
    type: TransferEnvelope['type'] = 'TRANSACTION'
  ): Promise<TransferEnvelope> {
    try {
      // Create the payload with unique ID
      const payload: TransferPayload = {
        id: this.generateId(),
        data,
        metadata: {
          createdAt: Date.now(),
        },
      };

      // Convert payload to string
      const payloadString = JSON.stringify(payload);

      // Generate one-time nonce
      const nonce = randomBytes(box.nonceLength);

      // Encrypt the payload
      const encryptedPayload = box(
        decodeUTF8(payloadString),
        nonce,
        decodeBase64(recipientPublicKey),
        this.ephemeralKeyPair.secretKey
      );

      // Combine nonce and encrypted data
      const fullPayload = new Uint8Array(nonce.length + encryptedPayload.length);
      fullPayload.set(nonce);
      fullPayload.set(encryptedPayload, nonce.length);

      // Create the envelope
      const envelope: TransferEnvelope = {
        version: 1,
        timestamp: Date.now(),
        type,
        senderPublicKey: this.getPublicKey(),
        recipientPublicKey,
        payload: encodeBase64(fullPayload),
        checksum: '', // Will be set below
      };

      // Calculate checksum of the envelope (excluding the checksum field itself)
      // Create an object without the checksum field for calculation
      const { checksum: _, ...envelopeWithoutChecksum } = envelope;
      const checksum = this.calculateChecksum(envelopeWithoutChecksum);

      return {
        ...envelope,
        checksum,
      };
    } catch (error) {
      throw new Error(`Failed to create transfer envelope: ${error}`);
    }
  }

  // Decrypt and verify a received envelope
  public async decryptEnvelope(envelope: TransferEnvelope): Promise<TransferPayload> {
    try {
      // Verify checksum first
      // Create an object without the checksum field for verification
      const { checksum: originalChecksum, ...envelopeWithoutChecksum } = envelope;
      const expectedChecksum = this.calculateChecksum(envelopeWithoutChecksum);

      if (expectedChecksum !== envelope.checksum) {
        throw new Error('Invalid envelope checksum');
      }

      // Verify recipient is us
      if (envelope.recipientPublicKey !== this.getPublicKey()) {
        throw new Error('Envelope is not intended for this recipient');
      }

      // Decode the full payload
      const fullPayload = decodeBase64(envelope.payload);

      // Split nonce and encrypted data
      const nonce = fullPayload.slice(0, box.nonceLength);
      const encryptedPayload = fullPayload.slice(box.nonceLength);

      // Decrypt the payload
      const decryptedPayload = box.open(
        encryptedPayload,
        nonce,
        decodeBase64(envelope.senderPublicKey),
        this.ephemeralKeyPair.secretKey
      );

      if (!decryptedPayload) {
        throw new Error('Failed to decrypt payload');
      }

      // Parse and return the payload
      const payloadString = encodeUTF8(decryptedPayload);
      return JSON.parse(payloadString);
    } catch (error) {
      throw new Error(`Failed to decrypt transfer envelope: ${error}`);
    }
  }

  // Calculate SHA-256 checksum of envelope
  private calculateChecksum(envelopeWithoutChecksum: Omit<TransferEnvelope, 'checksum'>): string {
    const hash = createHash('sha256');
    hash.update(JSON.stringify(envelopeWithoutChecksum));
    return hash.digest('base64');
  }

  // Generate unique ID for payloads
  private generateId(): string {
    const randomPart = randomBytes(12);
    const timestamp = new Date().getTime().toString(36);
    return `${timestamp}-${encodeBase64(randomPart)}`;
  }
}