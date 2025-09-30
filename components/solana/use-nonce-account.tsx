import { useSupabase } from '@/lib/supabase/supabase-provider';
import {
    ComputeBudgetProgram,
    Connection,
    LAMPORTS_PER_SOL,
    NonceAccount,
    PublicKey,
    SystemProgram,
    Transaction,
} from '@solana/web3.js';
import { useCallback, useEffect, useState } from 'react';
import { useCluster } from '../cluster/cluster-provider';
import { useWalletUi } from './use-wallet-ui';

export interface NonceAccountState {
  loading: boolean;
  error: Error | null;
  pubkey: PublicKey | null;
  funded: boolean;
  reservedBy: string | null;
  reservedAt: Date | null;
}

export function useNonceAccount() {
  const { selectedCluster } = useCluster();
  const { supabase } = useSupabase();
  const { publicKey } = useWalletUi();
  const [state, setState] = useState<NonceAccountState>({
    loading: false,
    error: null,
    pubkey: null,
    funded: false,
    reservedBy: null,
    reservedAt: null,
  });

  // Function to create a new nonce account
  const createNonceAccount = useCallback(async () => {
    if (!publicKey) throw new Error('Wallet not connected');
    
    setState(s => ({ ...s, loading: true, error: null }));
    
    try {
      const connection = new Connection(selectedCluster.endpoint);
      
      // Generate a new nonce account keypair with a unique seed
      const noncePubkey = new PublicKey(await generateNonceAccountSeed());
      
      const nonceAccount = SystemProgram.createNonceAccount({
        fromPubkey: publicKey,
        noncePubkey,
        authorizedPubkey: publicKey,
        lamports: await connection.getMinimumBalanceForRentExemption(80) + LAMPORTS_PER_SOL/100, // Extra lamports for fees
      });

      // Store the nonce account in Supabase
      const { data, error } = await supabase
        .from('nonce_accounts')
        .insert({
          pubkey: noncePubkey.toString(),
          funded: false,
          reserved_by: null,
        });

      if (error) throw error;

      setState(s => ({
        ...s,
        loading: false,
        pubkey: noncePubkey,
        funded: false,
      }));

      return nonceAccount;
    } catch (error) {
      setState(s => ({ ...s, loading: false, error: error as Error }));
      throw error;
    }
  }, [publicKey, selectedCluster.endpoint, supabase]);

  // Function to reserve a nonce account
  const reserveNonceAccount = useCallback(async () => {
    if (!publicKey) throw new Error('Wallet not connected');
    
    setState(s => ({ ...s, loading: true, error: null }));
    
    try {
      // Get an available nonce account
      const { data: nonceAccount, error } = await supabase
        .from('nonce_accounts')
        .select()
        .eq('funded', true)
        .is('reserved_by', null)
        .limit(1)
        .single();

      if (error) throw error;
      if (!nonceAccount) throw new Error('No available nonce accounts');

      // Reserve it
      const { data, error: updateError } = await supabase
        .from('nonce_accounts')
        .update({
          reserved_by: (await supabase.auth.getUser()).data.user?.id,
          reserved_at: new Date().toISOString(),
        })
        .eq('pubkey', nonceAccount.pubkey)
        .select()
        .single();

      if (updateError) throw updateError;

      setState(s => ({
        ...s,
        loading: false,
        pubkey: new PublicKey(nonceAccount.pubkey),
        funded: true,
        reservedBy: data.reserved_by,
        reservedAt: new Date(data.reserved_at),
      }));

      return new PublicKey(nonceAccount.pubkey);
    } catch (error) {
      setState(s => ({ ...s, loading: false, error: error as Error }));
      throw error;
    }
  }, [publicKey, supabase]);

  // Function to release a nonce account
  const releaseNonceAccount = useCallback(async (noncePubkey: PublicKey) => {
    setState(s => ({ ...s, loading: true, error: null }));
    
    try {
      const { error } = await supabase
        .from('nonce_accounts')
        .update({
          reserved_by: null,
          reserved_at: null,
        })
        .eq('pubkey', noncePubkey.toString());

      if (error) throw error;

      setState(s => ({
        ...s,
        loading: false,
        pubkey: null,
        funded: false,
        reservedBy: null,
        reservedAt: null,
      }));
    } catch (error) {
      setState(s => ({ ...s, loading: false, error: error as Error }));
      throw error;
    }
  }, [supabase]);

  // Function to get current nonce from account
  const getNonce = useCallback(async (noncePubkey: PublicKey) => {
    try {
      const connection = new Connection(selectedCluster.endpoint);
      const accountInfo = await connection.getAccountInfo(noncePubkey);
      
      if (!accountInfo) throw new Error('Nonce account not found');
      
      const nonceAccount = NonceAccount.fromAccountData(accountInfo.data);
      return nonceAccount.nonce;
    } catch (error) {
      console.error('Error getting nonce:', error);
      throw error;
    }
  }, [selectedCluster.endpoint]);

  // Function to advance nonce
  const advanceNonce = useCallback(async (
    noncePubkey: PublicKey,
    authorizedPubkey: PublicKey
  ) => {
    const connection = new Connection(selectedCluster.endpoint);
    const instruction = SystemProgram.nonceAdvance({
      noncePubkey,
      authorizedPubkey,
    });

    const transaction = new Transaction();
    transaction.add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 250_000 }),
      instruction
    );

    return transaction;
  }, [selectedCluster.endpoint]);

  // Auto-load state if we have a reserved nonce account
  useEffect(() => {
    const loadReservedNonce = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: nonceAccount } = await supabase
        .from('nonce_accounts')
        .select()
        .eq('reserved_by', user.id)
        .single();

      if (nonceAccount) {
        setState(s => ({
          ...s,
          pubkey: new PublicKey(nonceAccount.pubkey),
          funded: nonceAccount.funded,
          reservedBy: nonceAccount.reserved_by,
          reservedAt: nonceAccount.reserved_at ? new Date(nonceAccount.reserved_at) : null,
        }));
      }
    };

    loadReservedNonce();
  }, [supabase]);

  return {
    ...state,
    createNonceAccount,
    reserveNonceAccount,
    releaseNonceAccount,
    getNonce,
    advanceNonce,
  };
}

// Helper function to generate a unique seed for nonce accounts
async function generateNonceAccountSeed() {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return array;
}