import { useSupabase } from '@/lib/supabase/supabase-provider';
import {
    AuthorizeAPI,
    DeauthorizeAPI,
    GetCapabilitiesAPI,
    ReauthorizeAPI,
    transact
} from '@solana-mobile/mobile-wallet-adapter-protocol';
import { PublicKey } from '@solana/web3.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCluster } from '../cluster/cluster-provider';

export interface MobileWalletAdapterState {
  authorizing: boolean;
  authorizationError: Error | null;
  authorized: boolean;
  publicKey: PublicKey | null;
  connecting: boolean;
  connectionError: Error | null;
  connected: boolean;
  capabilities: {
    supportsSignAndSendTransactions: boolean;
    supportsSignTransactions: boolean;
    supportsSignMessages: boolean;
    supportsCloneAuthorization: boolean;
  };
}

export function useMobileWalletAdapter() {
  const { selectedCluster } = useCluster();
  const { supabase } = useSupabase();
  const [state, setState] = useState<MobileWalletAdapterState>({
    authorizing: false,
    authorizationError: null,
    authorized: false,
    publicKey: null,
    connecting: false,
    connectionError: null,
    connected: false,
    capabilities: {
      supportsSignAndSendTransactions: false,
      supportsSignTransactions: false,
      supportsSignMessages: false,
      supportsCloneAuthorization: false,
    },
  });

  const connect = useCallback(async () => {
    setState((s) => ({ ...s, connecting: true, connectionError: null }));
    try {
      const { accounts, capabilities } = await transact(async (wallet: AuthorizeAPI & GetCapabilitiesAPI) => {
        const authorization = await wallet.authorize({
          auth_token: "",  // Empty for initial authorization
          identity: {
            name: 'Zypp Wallet',
            uri: 'https://zypp.fun',
            icon: 'https://zypp.fun/icon.png',
          },
        });
        
        // Store wallet authorization in Supabase
        if (authorization.accounts[0]) {
          const { data, error } = await supabase
            .from('wallet_auth')
            .upsert({
              wallet_pubkey: authorization.accounts[0].address,
              user_id: (await supabase.auth.getUser()).data.user?.id,
            });

          if (error) {
            throw new Error('Failed to store wallet authorization');
          }
        }

        return {
          accounts: authorization.accounts,
          capabilities: await wallet.getCapabilities(),
        };
      });

      if (accounts[0]) {
        setState((s) => ({
          ...s,
          authorized: true,
          publicKey: new PublicKey(accounts[0].address),
          connecting: false,
          connected: true,
          capabilities: {
            supportsSignAndSendTransactions: capabilities.supports_sign_and_send_transactions,
            supportsSignTransactions: !!capabilities.supported_transaction_versions?.length,
            supportsSignMessages: capabilities.max_messages_per_request > 0,
            supportsCloneAuthorization: capabilities.supports_clone_authorization,
          },
        }));
      }
    } catch (error) {
      setState((s) => ({
        ...s,
        connecting: false,
        connectionError: error as Error,
      }));
      throw error;
    }
  }, [supabase]);

  const disconnect = useCallback(async () => {
    try {
      await transact(async (wallet: DeauthorizeAPI) => {
        await wallet.deauthorize({
          auth_token: "",  // Empty token for deauthorization
        });
      });

      // Remove wallet authorization from Supabase
      if (state.publicKey) {
        await supabase
          .from('wallet_auth')
          .delete()
          .eq('wallet_pubkey', state.publicKey.toBase58());
      }

      setState((s) => ({
        ...s,
        authorized: false,
        publicKey: null,
        connected: false,
      }));
    } catch (error) {
      console.error('Error disconnecting wallet:', error);
      throw error;
    }
  }, [state.publicKey, supabase]);

  const reauthorize = useCallback(async () => {
    setState((s) => ({ ...s, authorizing: true, authorizationError: null }));
    try {
      await transact(async (wallet: ReauthorizeAPI) => {
        await wallet.reauthorize({
          auth_token: "",  // Empty token for reauthorization
          identity: {
            name: 'Zypp Wallet',
            uri: 'https://zypp.fun',
            icon: 'https://zypp.fun/icon.png',
          },
        });
      });
      setState((s) => ({ ...s, authorizing: false, authorized: true }));
    } catch (error) {
      setState((s) => ({
        ...s,
        authorizing: false,
        authorizationError: error as Error,
      }));
      throw error;
    }
  }, []);

  // Auto-connect on startup
  useEffect(() => {
    const checkExistingAuth = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: walletAuth } = await supabase
        .from('wallet_auth')
        .select('wallet_pubkey')
        .eq('user_id', user.id)
        .single();

      if (walletAuth?.wallet_pubkey) {
        try {
          await reauthorize();
          setState((s) => ({
            ...s,
            publicKey: new PublicKey(walletAuth.wallet_pubkey),
            connected: true,
          }));
        } catch (error) {
          console.error('Failed to reauthorize wallet:', error);
        }
      }
    };

    checkExistingAuth();
  }, [reauthorize, supabase]);

  return useMemo(
    () => ({
      ...state,
      connect,
      disconnect,
      reauthorize,
    }),
    [state, connect, disconnect, reauthorize]
  );
}