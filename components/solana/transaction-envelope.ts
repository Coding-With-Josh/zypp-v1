import { PublicKey, VersionedTransaction } from '@solana/web3.js';
import { createHash } from 'crypto';
import { randomBytes, secretbox } from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { Asset } from './asset-types';

/**
 * Status of a transaction envelope
 */
export enum TransactionEnvelopeStatus {
  DRAFT = 'draft',           // Initial state, transaction created but not sent
  PENDING = 'pending',       // Sent to recipient but not yet executed
  EXECUTING = 'executing',   // Transaction is being executed
  COMPLETED = 'completed',   // Successfully executed on-chain
  FAILED = 'failed',         // Failed to execute
  EXPIRED = 'expired',       // Nonce or transaction expired
  REJECTED = 'rejected'      // Recipient rejected the transaction
}

/**
 * Metadata about the transaction and its current state
 */
export interface TransactionEnvelopeMeta {
  id: string;                // Unique identifier for this envelope
  version: number;           // Protocol version
  timestamp: number;         // Creation timestamp
  expiresAt: number;        // Expiration timestamp
  status: TransactionEnvelopeStatus;
  sender: string;           // Sender's public key
  recipient: string;        // Recipient's public key
  asset: Asset;            // Complete asset information including metadata
  nonceAccount?: string;   // Durable nonce account if used
}

/**
 * The encrypted contents of the transaction envelope
 */
export interface TransactionEnvelopeContent {
  transaction: string;      // Base64 encoded serialized transaction
  metadata: {              // Additional metadata for transaction execution
    blockHash?: string;
    lastValidBlockHeight?: number;
    minContextSlot?: number;
    [key: string]: any;
  };
}

/**
 * The complete transaction envelope structure
 */
export interface TransactionEnvelope {
  meta: TransactionEnvelopeMeta;
  content: string;         // Base64 encoded encrypted TransactionEnvelopeContent
  nonce: string;          // Base64 encoded nonce used for encryption
  checksum: string;       // SHA-256 checksum of meta + content for integrity
}

/**
 * Options for creating a transaction envelope
 */
export interface CreateEnvelopeOptions {
  transaction: VersionedTransaction;
  sender: PublicKey;
  recipient: PublicKey;
  asset: Asset;
  expiresIn?: number;     // Expiration time in milliseconds (default: 24 hours)
  metadata?: Record<string, any>;
}

/**
 * Creates a new transaction envelope
 */
export function createTransactionEnvelope(
  options: CreateEnvelopeOptions
): TransactionEnvelope {
  const {
    transaction,
    sender,
    recipient,
    asset,
    expiresIn = 24 * 60 * 60 * 1000, // 24 hours default
    metadata = {}
  } = options;

  // Create envelope metadata
  const meta: TransactionEnvelopeMeta = {
    id: generateEnvelopeId(),
    version: 1,
    timestamp: Date.now(),
    expiresAt: Date.now() + expiresIn,
    status: TransactionEnvelopeStatus.DRAFT,
    sender: sender.toString(),
    recipient: recipient.toString(),
    asset
  };

  // Create envelope content
  const content: TransactionEnvelopeContent = {
    transaction: encodeBase64(transaction.serialize()),
    metadata
  };

  // Generate encryption nonce
  const nonce = randomBytes(secretbox.nonceLength);

  // Convert content to string and encrypt
  const contentString = JSON.stringify(content);
  const contentBytes = decodeUTF8(contentString);
  const key = deriveEncryptionKey(sender.toString(), recipient.toString());
  const encryptedContent = secretbox(contentBytes, nonce, key);

  // Create the envelope without checksum
  const envelopeWithoutChecksum = {
    meta,
    content: encodeBase64(encryptedContent),
    nonce: encodeBase64(nonce)
  };

  // Calculate checksum
  const checksum = calculateEnvelopeChecksum(envelopeWithoutChecksum);

  // Create final envelope with checksum
  const envelope: TransactionEnvelope = {
    ...envelopeWithoutChecksum,
    checksum
  };

  return envelope;
}

/**
 * Validates and decrypts a transaction envelope
 */
export function decryptTransactionEnvelope(
  envelope: TransactionEnvelope,
  sender: string,
  recipient: string
): TransactionEnvelopeContent {
  // Verify checksum
  const { checksum: originalChecksum, ...envelopeWithoutChecksum } = envelope;
  const expectedChecksum = calculateEnvelopeChecksum(envelopeWithoutChecksum);
  
  if (expectedChecksum !== originalChecksum) {
    throw new Error('Invalid envelope checksum');
  }

  // Verify expiration
  if (Date.now() > envelope.meta.expiresAt) {
    throw new Error('Transaction envelope has expired');
  }

  // Verify sender and recipient
  if (envelope.meta.sender !== sender || envelope.meta.recipient !== recipient) {
    throw new Error('Invalid sender or recipient');
  }

  // Decrypt content
  const key = deriveEncryptionKey(sender, recipient);
  const nonce = decodeBase64(envelope.nonce);
  const encryptedContent = decodeBase64(envelope.content);
  
  const decryptedBytes = secretbox.open(encryptedContent, nonce, key);
  if (!decryptedBytes) {
    throw new Error('Failed to decrypt envelope content');
  }

  // Parse and return content
  const contentString = encodeUTF8(decryptedBytes);
  return JSON.parse(contentString);
}

/**
 * Derives a symmetric encryption key from sender and recipient public keys
 */
function deriveEncryptionKey(sender: string, recipient: string): Uint8Array {
  const hash = createHash('sha256');
  hash.update(sender + recipient);
  return decodeBase64(hash.digest('base64'));
}

/**
 * Generates a unique ID for an envelope
 */
function generateEnvelopeId(): string {
  const timestamp = Date.now().toString(36);
  const random = randomBytes(8);
  return `${timestamp}-${encodeBase64(random)}`;
}

/**
 * Calculates a checksum for envelope integrity verification
 */
function calculateEnvelopeChecksum(envelopeWithoutChecksum: Omit<TransactionEnvelope, 'checksum'>): string {
  const hash = createHash('sha256');
  hash.update(JSON.stringify(envelopeWithoutChecksum));
  return hash.digest('base64');
}