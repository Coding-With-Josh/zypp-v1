import { createTransferInstruction, getAssociatedTokenAddress } from '@solana/spl-token';
import { Connection, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { useCallback, useState } from 'react';
import { Asset, AssetType } from './asset-types';
import { useConnection } from './solana-provider';
import { TransactionEnvelopeStatus } from './transaction-envelope';
import { useTransactionPackaging } from './transaction-packaging';
import { useWalletUi } from './use-wallet-ui';

export interface TransactionDraft {
  id: string;
  sender: string;
  recipient: string;
  amount: number;
  assetType: AssetType;
  status: TransactionEnvelopeStatus;
  timestamp: number;
  metadata?: Record<string, any>;
}

interface CreateDraftOptions {
  recipient: string;
  amount: number;
  assetType: AssetType;
  metadata?: Record<string, any>;
}

interface ValidateDraftOptions {
  draftId: string;
  connection?: Connection;
}

interface ExecuteDraftOptions {
  draftId: string;
  connection?: Connection;
}

export function useTransactionDrafting() {
  const [drafts, setDrafts] = useState<Record<string, TransactionDraft>>({});
  const connection = useConnection();
  const { publicKey } = useWalletUi();
  const { packageTransaction, serializePackage } = useTransactionPackaging();

  // Create a new transaction draft
  const createDraft = useCallback(async (options: CreateDraftOptions): Promise<string> => {
    if (!publicKey) {
      throw new Error('Wallet not connected');
    }

    const { recipient, amount, assetType, metadata } = options;

    try {
      // Validate recipient
      const recipientPubkey = new PublicKey(recipient);

      // Create draft
      const draft: TransactionDraft = {
        id: `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        sender: publicKey.toString(),
        recipient: recipientPubkey.toString(),
        amount,
        assetType,
        status: TransactionEnvelopeStatus.DRAFT,
        timestamp: Date.now(),
        metadata
      };

      // Store draft
      setDrafts(prev => ({
        ...prev,
        [draft.id]: draft
      }));

      return draft.id;
    } catch (error) {
      throw new Error(`Failed to create draft: ${error}`);
    }
  }, [publicKey]);

  // Validate a draft transaction
  const validateDraft = useCallback(async (options: ValidateDraftOptions): Promise<boolean> => {
    const { draftId } = options;
    const draft = drafts[draftId];
    
    if (!draft) {
      throw new Error('Draft not found');
    }

    try {
      // Check balances and other validations here
      // This will be expanded based on asset type

      return true;
    } catch (error) {
      throw new Error(`Draft validation failed: ${error}`);
    }
  }, [drafts]);

  // Package and prepare a draft for execution
  const packageDraft = useCallback(async (draftId: string) => {
    const draft = drafts[draftId];
    
    if (!draft) {
      throw new Error('Draft not found');
    }

    if (!publicKey) {
      throw new Error('Wallet not connected');
    }

    try {
      // Create appropriate asset structure based on draft
      const asset: Asset = {
        metadata: draft.assetType === AssetType.NATIVE
          ? {
              assetType: AssetType.NATIVE,
              name: 'SOL',
              symbol: 'SOL',
              decimals: 9
            }
          : {
              assetType: AssetType.TOKEN,
              name: draft.metadata?.name,
              symbol: draft.metadata?.symbol,
              mint: draft.metadata?.mint,
              decimals: draft.metadata?.decimals ?? 0
            },
        amount: {
          amount: draft.amount.toString(),
          uiAmount: draft.amount,
          decimals: draft.assetType === AssetType.NATIVE ? 9 : (draft.metadata?.decimals ?? 0)
        }
      };

      // Create transfer instruction based on asset type
      let transferInstruction;
      if (draft.assetType === AssetType.NATIVE) {
        transferInstruction = SystemProgram.transfer({
          fromPubkey: new PublicKey(draft.sender),
          toPubkey: new PublicKey(draft.recipient),
          lamports: draft.amount
        });
      } else {
        const mint = new PublicKey(draft.metadata?.mint ?? '');
        const sourceAccount = await getAssociatedTokenAddress(mint, new PublicKey(draft.sender));
        const destinationAccount = await getAssociatedTokenAddress(mint, new PublicKey(draft.recipient));
        
        transferInstruction = createTransferInstruction(
          sourceAccount,
          destinationAccount,
          new PublicKey(draft.sender),
          BigInt(draft.amount)
        );
      }

      // Create versioned transaction
      const messageV0 = new TransactionMessage({
        payerKey: new PublicKey(draft.sender),
        recentBlockhash: (await connection.getLatestBlockhash()).blockhash,
        instructions: [transferInstruction]
      }).compileToV0Message();
      
      const transaction = new VersionedTransaction(messageV0);

      // Package the transaction
      const pkg = await packageTransaction({
        transaction,
        sender: new PublicKey(draft.sender),
        recipient: new PublicKey(draft.recipient),
        asset,
        metadata: draft.metadata
      });

      // Update draft status
      setDrafts(prev => ({
        ...prev,
        [draftId]: {
          ...prev[draftId],
          status: TransactionEnvelopeStatus.PENDING
        }
      }));

      return serializePackage(pkg);
    } catch (error) {
      throw new Error(`Failed to package draft: ${error}`);
    }
  }, [drafts, publicKey, packageTransaction, serializePackage]);

  // Get a draft by ID
  const getDraft = useCallback((draftId: string): TransactionDraft | undefined => {
    return drafts[draftId];
  }, [drafts]);

  // List all drafts
  const listDrafts = useCallback((): TransactionDraft[] => {
    return Object.values(drafts).sort((a, b) => b.timestamp - a.timestamp);
  }, [drafts]);

  // Update draft status
  const updateDraftStatus = useCallback((draftId: string, status: TransactionEnvelopeStatus) => {
    setDrafts(prev => ({
      ...prev,
      [draftId]: {
        ...prev[draftId],
        status
      }
    }));
  }, []);

  return {
    createDraft,
    validateDraft,
    packageDraft,
    getDraft,
    listDrafts,
    updateDraftStatus
  };
}