
/**
 * Supported asset types in the system
 */
export enum AssetType {
  NATIVE = 'NATIVE',       // Native SOL
  TOKEN = 'TOKEN',         // SPL Tokens
  NFT = 'NFT',            // NFTs (both compressed and regular)
  CNFT = 'CNFT',          // Specifically compressed NFTs
  MEMO = 'MEMO',          // Pure memo/message transfer
  CUSTOM = 'CUSTOM'        // Custom asset types (extensible)
}

/**
 * Base metadata interface that all asset types extend
 */
export interface BaseAssetMetadata {
  assetType: AssetType;
  name?: string;
  symbol?: string;
  description?: string;
  imageUrl?: string;
}

/**
 * Metadata specific to native SOL transfers
 */
export interface NativeMetadata extends BaseAssetMetadata {
  assetType: AssetType.NATIVE;
  decimals: number;
}

/**
 * Metadata specific to SPL token transfers
 */
export interface TokenMetadata extends BaseAssetMetadata {
  assetType: AssetType.TOKEN;
  mint: string;
  decimals: number;
  tokenAddress?: string;    // Token account address
  tokenProgram?: string;    // Custom token program if not using default SPL
}

/**
 * Metadata specific to NFT transfers
 */
export interface NFTMetadata extends BaseAssetMetadata {
  assetType: AssetType.NFT;
  mint: string;
  collection?: string;
  attributes?: Record<string, any>;
  creators?: Array<{
    address: string;
    share: number;
  }>;
  royalties?: number;
  metadataUrl?: string;
}

/**
 * Metadata specific to compressed NFT transfers
 */
export interface CNFTMetadata extends Omit<NFTMetadata, 'assetType'> {
  assetType: AssetType.CNFT;
  merkleTree: string;      // Address of the merkle tree
  leafIndex: number;       // Index in the merkle tree
  proof?: string[];        // Merkle proof if needed
}

/**
 * Metadata for pure memo/message transfers
 */
export interface MemoMetadata extends BaseAssetMetadata {
  assetType: AssetType.MEMO;
  memoType?: 'text' | 'structured' | 'encrypted';
  encoding?: string;
}

/**
 * Metadata for custom asset types
 */
export interface CustomMetadata extends BaseAssetMetadata {
  assetType: AssetType.CUSTOM;
  customType: string;
  [key: string]: any;      // Additional custom fields
}

/**
 * Union type of all possible asset metadata
 */
export type AssetMetadata = 
  | NativeMetadata 
  | TokenMetadata 
  | NFTMetadata 
  | CNFTMetadata 
  | MemoMetadata 
  | CustomMetadata;

/**
 * Interface for asset amount representation
 */
export interface AssetAmount {
  amount: string | number;  // Using string for large numbers
  uiAmount: number;        // Human-readable amount
  decimals: number;
}

/**
 * Complete asset information
 */
export interface Asset {
  metadata: AssetMetadata;
  amount?: AssetAmount;    // Optional as some assets (like NFTs) don't need amounts
  programId?: string;      // Custom program ID if not using default
  extraInstructions?: {    // Additional instructions needed for the transfer
    before?: Array<any>;   // Instructions to execute before main transfer
    after?: Array<any>;    // Instructions to execute after main transfer
  };
}