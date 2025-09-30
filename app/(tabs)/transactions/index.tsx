import { TransactionScreen } from '@/components/solana/transaction-screen';
import { Stack } from 'expo-router';

export default function TransactionsPage() {
  return (
    <>
      <Stack.Screen options={{ title: 'Transactions' }} />
      <TransactionScreen />
    </>
  );
}