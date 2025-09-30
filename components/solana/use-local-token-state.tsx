import { useSupabase } from '@/lib/supabase/supabase-provider';
import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { useCallback, useEffect, useState } from 'react';
import { useCluster } from '../cluster/cluster-provider';
import { useWalletUi } from './use-wallet-ui';

export interface LocalTokenBalance {
  mint: string | null;  // null for SOL
  actualBalance: number;
  pendingDebits: number;
  pendingCredits: number;
  availableBalance: number;
}

interface PendingTransfer {
  id: string;
  from: string;
  to: string;
  mint: string | null;
  amount: number;
  timestamp: number;
  status: 'pending' | 'confirming' | 'confirmed' | 'failed';
}

export function useLocalTokenState() {
  const { selectedCluster } = useCluster();
  const { supabase } = useSupabase();
  const { publicKey } = useWalletUi();
  const [balances, setBalances] = useState<{ [key: string]: LocalTokenBalance }>({});
  const [pendingTransfers, setPendingTransfers] = useState<PendingTransfer[]>([]);

  // Update actual balances from chain
  const refreshBalances = useCallback(async () => {
    if (!publicKey) return;

    try {
      const connection = new Connection(selectedCluster.endpoint);
      
      // Get SOL balance
      const solBalance = await connection.getBalance(publicKey);
      
      // Get token balances (TODO: implement when adding SPL tokens)
      // const tokenAccounts = await connection.getParsedTokenAccountsByOwner(...);

      setBalances(current => ({
        ...current,
        'SOL': {
          mint: null,
          actualBalance: solBalance / LAMPORTS_PER_SOL,
          pendingDebits: current['SOL']?.pendingDebits || 0,
          pendingCredits: current['SOL']?.pendingCredits || 0,
          availableBalance: (solBalance / LAMPORTS_PER_SOL) - (current['SOL']?.pendingDebits || 0),
        }
      }));

    } catch (error) {
      console.error('Error refreshing balances:', error);
    }
  }, [publicKey, selectedCluster.endpoint]);

  // Check if a transfer is possible
  const canTransfer = useCallback((mint: string | null, amount: number): boolean => {
    const balance = balances[mint || 'SOL'];
    if (!balance) return false;
    return balance.availableBalance >= amount;
  }, [balances]);

  // Start a local transfer
  const startTransfer = useCallback(async (
    to: PublicKey,
    amount: number,
    mint: string | null = null // null for SOL
  ) => {
    if (!publicKey) throw new Error('Wallet not connected');
    if (!canTransfer(mint, amount)) throw new Error('Insufficient balance');

    const transfer: PendingTransfer = {
      id: crypto.randomUUID(),
      from: publicKey.toBase58(),
      to: to.toBase58(),
      mint,
      amount,
      timestamp: Date.now(),
      status: 'pending'
    };

    // Update local state immediately
    setPendingTransfers(current => [...current, transfer]);
    setBalances(current => ({
      ...current,
      [mint || 'SOL']: {
        ...current[mint || 'SOL']!,
        pendingDebits: (current[mint || 'SOL']?.pendingDebits || 0) + amount,
        availableBalance: (current[mint || 'SOL']?.availableBalance || 0) - amount,
      }
    }));

    // Store in Supabase
    const { error } = await supabase
      .from('dropfi_transactions')
      .insert({
        owner: (await supabase.auth.getUser()).data.user?.id,
        kind: mint ? 'TOKEN' : 'SOL',
        from_pub: publicKey.toBase58(),
        to_pub: to.toBase58(),
        mint,
        amount,
        metadata: { transfer_id: transfer.id },
        status: 'PENDING',
        checksum: '', // Will be set when envelope is created
        raw_tx_base64: '', // Will be set when transaction is created
      });

    if (error) {
      // Revert local state on error
      setPendingTransfers(current => current.filter(t => t.id !== transfer.id));
      setBalances(current => ({
        ...current,
        [mint || 'SOL']: {
          ...current[mint || 'SOL']!,
          pendingDebits: (current[mint || 'SOL']?.pendingDebits || 0) - amount,
          availableBalance: (current[mint || 'SOL']?.availableBalance || 0) + amount,
        }
      }));
      throw error;
    }

    return transfer.id;
  }, [publicKey, canTransfer, supabase]);

  // Confirm a transfer (when it hits the chain)
  const confirmTransfer = useCallback(async (transferId: string) => {
    setPendingTransfers(current => 
      current.map(t => 
        t.id === transferId 
          ? { ...t, status: 'confirmed' }
          : t
      )
    );

    const transfer = pendingTransfers.find(t => t.id === transferId);
    if (!transfer) return;

    // Update balances
    setBalances(current => ({
      ...current,
      [transfer.mint || 'SOL']: {
        ...current[transfer.mint || 'SOL']!,
        pendingDebits: (current[transfer.mint || 'SOL']?.pendingDebits || 0) - transfer.amount,
        actualBalance: (current[transfer.mint || 'SOL']?.actualBalance || 0) - transfer.amount,
      }
    }));

    // Update transaction status in Supabase
    await supabase
      .from('dropfi_transactions')
      .update({ status: 'COMPLETED' })
      .eq('metadata->transfer_id', transferId);

  }, [pendingTransfers, supabase]);

  // Fail a transfer (if it can't be completed)
  const failTransfer = useCallback(async (transferId: string) => {
    setPendingTransfers(current => 
      current.map(t => 
        t.id === transferId 
          ? { ...t, status: 'failed' }
          : t
      )
    );

    const transfer = pendingTransfers.find(t => t.id === transferId);
    if (!transfer) return;

    // Revert balance changes
    setBalances(current => ({
      ...current,
      [transfer.mint || 'SOL']: {
        ...current[transfer.mint || 'SOL']!,
        pendingDebits: (current[transfer.mint || 'SOL']?.pendingDebits || 0) - transfer.amount,
        availableBalance: (current[transfer.mint || 'SOL']?.availableBalance || 0) + transfer.amount,
      }
    }));

    // Update transaction status in Supabase
    await supabase
      .from('dropfi_transactions')
      .update({ status: 'FAILED' })
      .eq('metadata->transfer_id', transferId);

  }, [pendingTransfers, supabase]);

  // Load initial state
  useEffect(() => {
    if (!publicKey) return;

    // Load balances
    refreshBalances();

    // Load pending transfers
    const loadTransfers = async () => {
      const { data: transactions } = await supabase
        .from('dropfi_transactions')
        .select()
        .eq('from_pub', publicKey.toBase58())
        .eq('status', 'PENDING');

      if (!transactions) return;

      const transfers: PendingTransfer[] = transactions.map(tx => ({
        id: tx.metadata.transfer_id,
        from: tx.from_pub,
        to: tx.to_pub,
        mint: tx.mint,
        amount: Number(tx.amount),
        timestamp: new Date(tx.created_at).getTime(),
        status: 'pending'
      }));

      setPendingTransfers(transfers);
      
      // Update balances with pending transfers
      transfers.forEach(transfer => {
        setBalances(current => ({
          ...current,
          [transfer.mint || 'SOL']: {
            ...current[transfer.mint || 'SOL']!,
            pendingDebits: (current[transfer.mint || 'SOL']?.pendingDebits || 0) + transfer.amount,
            availableBalance: (current[transfer.mint || 'SOL']?.availableBalance || 0) - transfer.amount,
          }
        }));
      });
    };

    loadTransfers();
  }, [publicKey, refreshBalances, supabase]);

  return {
    balances,
    pendingTransfers,
    refreshBalances,
    canTransfer,
    startTransfer,
    confirmTransfer,
    failTransfer,
  };
}