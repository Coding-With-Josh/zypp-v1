import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { Card, Text, useTheme, ActivityIndicator } from 'react-native-paper';
import { useLocalTokenState } from './use-local-token-state';
import { useWalletUi } from './use-wallet-ui';
import { useSupabase } from '@/lib/supabase/supabase-provider';
import { ellipsify } from '@/utils/ellipsify';
import { lamportsToSol } from '@/utils/lamports-to-sol';

interface Transaction {
  id: string;
  type: 'send' | 'receive';
  amount: number;
  assetType: string;
  otherParty: string;
  status: string;
  timestamp: Date;
}

export function TransactionHistory() {
  const theme = useTheme();
  const { publicKey } = useWalletUi();
  const { pendingTransfers } = useLocalTokenState();
  const { supabase } = useSupabase();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadTransactions = useCallback(async () => {
    if (!publicKey) return;

    try {
      setLoading(true);
      
      // Get transactions from Supabase
      const { data: dbTransactions } = await supabase
        .from('dropfi_transactions')
        .select('*')
        .or(`from_pub.eq.${publicKey.toString()},to_pub.eq.${publicKey.toString()}`)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!dbTransactions) return;

      // Convert to our format
      const formattedTransactions: Transaction[] = dbTransactions.map(tx => ({
        id: tx.id,
        type: tx.from_pub === publicKey.toString() ? 'send' : 'receive',
        amount: Number(tx.amount),
        assetType: tx.kind,
        otherParty: tx.from_pub === publicKey.toString() ? tx.to_pub : tx.from_pub,
        status: tx.status.toLowerCase(),
        timestamp: new Date(tx.created_at),
      }));

      // Add pending transfers that might not be in DB yet
      const pendingTxs: Transaction[] = pendingTransfers
        .filter(transfer => !formattedTransactions.some(tx => tx.id === transfer.id))
        .map(transfer => ({
          id: transfer.id,
          type: transfer.from === publicKey.toString() ? 'send' : 'receive',
          amount: transfer.amount,
          assetType: transfer.mint ? 'TOKEN' : 'SOL',
          otherParty: transfer.from === publicKey.toString() ? transfer.to : transfer.from,
          status: transfer.status,
          timestamp: new Date(transfer.timestamp),
        }));

      setTransactions([...pendingTxs, ...formattedTransactions]);
    } catch (error) {
      console.error('Error loading transactions:', error);
    } finally {
      setLoading(false);
    }
  }, [publicKey, supabase, pendingTransfers]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTransactions();
    setRefreshing(false);
  }, [loadTransactions]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  if (!publicKey) {
    return (
      <Card style={{ margin: 16 }}>
        <Card.Content>
          <Text>Connect your wallet to view transactions</Text>
        </Card.Content>
      </Card>
    );
  }

  if (loading && !refreshing) {
    return (
      <Card style={{ margin: 16 }}>
        <Card.Content style={{ alignItems: 'center' }}>
          <ActivityIndicator />
          <Text>Loading transactions...</Text>
        </Card.Content>
      </Card>
    );
  }

  return (
    <ScrollView
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      style={{ flex: 1 }}
    >
      {transactions.length === 0 ? (
        <Card style={{ margin: 16 }}>
          <Card.Content>
            <Text>No transactions yet</Text>
          </Card.Content>
        </Card>
      ) : (
        transactions.map((tx) => (
          <Card
            key={tx.id}
            style={{
              margin: 16,
              marginTop: 8,
              marginBottom: 8,
              backgroundColor:
                tx.status === 'pending'
                  ? theme.colors.primaryContainer
                  : tx.status === 'failed'
                  ? theme.colors.errorContainer
                  : theme.colors.surfaceVariant,
            }}
          >
            <Card.Content>
              <Text variant="titleMedium">
                {tx.type === 'send' ? 'Sent' : 'Received'} {tx.assetType}
              </Text>
              <Text variant="bodyLarge">
                {tx.type === 'send' ? '-' : '+'}{lamportsToSol(tx.amount)} {tx.assetType}
              </Text>
              <Text variant="bodySmall">
                {tx.type === 'send' ? 'To' : 'From'}: {ellipsify(tx.otherParty)}
              </Text>
              <Text variant="bodySmall">
                Status: {tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
              </Text>
              <Text variant="bodySmall">
                {tx.timestamp.toLocaleString()}
              </Text>
            </Card.Content>
          </Card>
        ))
      )}
    </ScrollView>
  );
}