import { useSupabase } from '@/lib/supabase/supabase-provider';
import { PublicKey } from '@solana/web3.js';
import { useCallback, useState } from 'react';
import { useLocalTokenState } from './use-local-token-state';
import { useWalletUi } from './use-wallet-ui';

export type AssetType = 'SOL' | 'TOKEN' | 'NFT';

export interface TransactionDraft {
  id: string;
  assetType: AssetType;
  fromPubkey: string;
  toPubkey: string;
  mint?: string;
  amount: number;
  metadata: {
    offline: boolean;
    requiresNonce: boolean;
    description?: string;
    tokenName?: string;
    tokenSymbol?: string;
    tokenDecimals?: number;
  };
  status: 'draft' | 'ready' | 'sending' | 'complete' | 'failed';
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function useTransactionDrafting() {
  const { publicKey } = useWalletUi();
  const { canTransfer, startTransfer } = useLocalTokenState();
  const { supabase } = useSupabase();
  const [currentDraft, setCurrentDraft] = useState<TransactionDraft | null>(null);

  // Start a new transaction draft
  const createDraft = useCallback(async (
    assetType: AssetType,
    toPubkey: string,
    amount: number,
    mint?: string,
    metadata: Partial<TransactionDraft['metadata']> = {}
  ) => {
    if (!publicKey) throw new Error('Wallet not connected');

    const draft: TransactionDraft = {
      id: crypto.randomUUID(),
      assetType,
      fromPubkey: publicKey.toString(),
      toPubkey,
      mint,
      amount,
      metadata: {
        offline: false, // Will be set based on connectivity
        requiresNonce: false, // Will be determined during validation
        ...metadata
      },
      status: 'draft',
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Store in Supabase
    const { error } = await supabase
      .from('dropfi_transactions')
      .insert({
        owner: (await supabase.auth.getUser()).data.user?.id,
        kind: assetType,
        from_pub: draft.fromPubkey,
        to_pub: draft.toPubkey,
        mint: draft.mint,
        amount: draft.amount,
        metadata: {
          draft_id: draft.id,
          ...draft.metadata
        },
        status: 'DRAFT',
        checksum: '', // Will be set when packaged
        raw_tx_base64: '', // Will be set when packaged
      });

    if (error) throw error;

    setCurrentDraft(draft);
    return draft;
  }, [publicKey, supabase]);

  // Update an existing draft
  const updateDraft = useCallback(async (
    draftId: string,
    updates: Partial<TransactionDraft>
  ) => {
    if (!currentDraft || currentDraft.id !== draftId) {
      throw new Error('No active draft with this ID');
    }

    const updatedDraft = {
      ...currentDraft,
      ...updates,
      updatedAt: new Date()
    };

    // Update in Supabase
    const { error } = await supabase
      .from('dropfi_transactions')
      .update({
        metadata: {
          ...updatedDraft.metadata,
          draft_id: updatedDraft.id
        },
        status: updatedDraft.status === 'ready' ? 'PENDING' : 'DRAFT'
      })
      .eq('metadata->draft_id', draftId);

    if (error) throw error;

    setCurrentDraft(updatedDraft);
    return updatedDraft;
  }, [currentDraft, supabase]);

  // Validate the current draft
  const validateDraft = useCallback(async () => {
    if (!currentDraft) throw new Error('No active draft');
    if (!publicKey) throw new Error('Wallet not connected');

    const errors: string[] = [];

    // Basic validation
    try {
      new PublicKey(currentDraft.toPubkey);
    } catch {
      errors.push('Invalid recipient address');
    }

    if (currentDraft.amount <= 0) {
      errors.push('Amount must be greater than 0');
    }

    // Check balance
    if (!canTransfer(currentDraft.mint || null, currentDraft.amount)) {
      errors.push('Insufficient balance');
    }

    // If there are errors, update the draft status
    if (errors.length > 0) {
      await updateDraft(currentDraft.id, {
        status: 'failed',
        error: errors.join(', ')
      });
      return false;
    }

    // Mark as ready
    await updateDraft(currentDraft.id, {
      status: 'ready',
      error: undefined
    });
    return true;
  }, [currentDraft, publicKey, canTransfer, updateDraft]);

  // Execute the draft as a local transfer
  const executeDraft = useCallback(async () => {
    if (!currentDraft) throw new Error('No active draft');
    if (currentDraft.status !== 'ready') throw new Error('Draft not ready');

    try {
      // Start the transfer
      await startTransfer(
        new PublicKey(currentDraft.toPubkey),
        currentDraft.amount,
        currentDraft.mint || null
      );

      // Update draft status
      await updateDraft(currentDraft.id, {
        status: 'complete'
      });

      // Clear current draft
      setCurrentDraft(null);
    } catch (error) {
      await updateDraft(currentDraft.id, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'Transfer failed'
      });
      throw error;
    }
  }, [currentDraft, startTransfer, updateDraft]);

  // Load an existing draft
  const loadDraft = useCallback(async (draftId: string) => {
    const { data: transaction, error } = await supabase
      .from('dropfi_transactions')
      .select()
      .eq('metadata->draft_id', draftId)
      .single();

    if (error) throw error;
    if (!transaction) throw new Error('Draft not found');

    const draft: TransactionDraft = {
      id: transaction.metadata.draft_id,
      assetType: transaction.kind as AssetType,
      fromPubkey: transaction.from_pub,
      toPubkey: transaction.to_pub,
      mint: transaction.mint,
      amount: Number(transaction.amount),
      metadata: transaction.metadata,
      status: transaction.status === 'PENDING' ? 'ready' : 'draft',
      createdAt: new Date(transaction.created_at),
      updatedAt: new Date(transaction.created_at)
    };

    setCurrentDraft(draft);
    return draft;
  }, [supabase]);

  return {
    currentDraft,
    createDraft,
    updateDraft,
    validateDraft,
    executeDraft,
    loadDraft
  };
}