import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, TextInput } from 'react-native-paper';
import { AppDropdown } from '../app-dropdown';
import { AppText } from '../app-text';
import { AppView } from '../app-view';
import { AssetType } from '../solana/asset-types';
import { useTransactionDrafting } from '../solana/use-transaction-drafting';
import { useWalletUi } from '../solana/use-wallet-ui';

interface SavedTransaction {
  id: string;
  recipient: string;
  amount: string;
  assetType: AssetType;
  tokenMint?: string;
  packagedData: string;
}

export function AccountFeatureOffline() {
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [assetType, setAssetType] = useState(AssetType.NATIVE);
  const [tokenMint, setTokenMint] = useState('');
  const [savedTransactions, setSavedTransactions] = useState<SavedTransaction[]>([]);

  const { createDraft, packageDraft } = useTransactionDrafting();
  const { publicKey, connected } = useWalletUi();

  const handleCreateOfflineTransaction = async () => {
    try {
      // Validate inputs
      if (!recipient || !amount || !publicKey || !connected) {
        alert('Please fill in all required fields and connect wallet');
        return;
      }

      if (assetType === AssetType.TOKEN && !tokenMint) {
        alert('Please enter token mint address');
        return;
      }

      // Create draft
      const draftId = await createDraft({
        recipient,
        amount: Number(amount),
        assetType,
        metadata: assetType === AssetType.TOKEN ? {
          mint: tokenMint,
          decimals: 9,
          name: 'Token',
          symbol: 'TKN'
        } : undefined
      });

      // Package the transaction
      const packagedData = await packageDraft(draftId);

      // Save transaction
      setSavedTransactions(prev => [...prev, {
        id: draftId,
        recipient,
        amount,
        assetType,
        tokenMint,
        packagedData: JSON.stringify(packagedData)
      }]);

      // Clear form
      setRecipient('');
      setAmount('');
      setTokenMint('');
    } catch (error) {
      console.error('Error creating offline transaction:', error);
      alert('Error creating transaction: ' + (error as Error).message);
    }
  };

  const handleImportTransaction = () => {
    // TODO: Implement import functionality
  };

  const handleExportTransaction = async (packagedData: string) => {
    try {
      await Clipboard.setStringAsync(packagedData);
      alert('Transaction data copied to clipboard');
    } catch (error) {
      console.error('Error copying to clipboard:', error);
      alert('Error exporting transaction');
    }
  };

  return (
    <AppView>
      <AppText variant="titleLarge">Create Offline Transaction</AppText>
      
      <View style={{ gap: 16, marginTop: 16 }}>
        <TextInput
          label="Recipient Address"
          value={recipient}
          onChangeText={setRecipient}
          mode="outlined"
        />

        <TextInput
          label="Amount"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          mode="outlined"
        />

        <AppDropdown
          items={['SOL', 'Token']}
          selectedItem={assetType === AssetType.NATIVE ? 'SOL' : 'Token'}
          selectItem={(item) => setAssetType(item === 'SOL' ? AssetType.NATIVE : AssetType.TOKEN)}
        />

        {assetType === AssetType.TOKEN && (
          <TextInput
            label="Token Mint Address"
            value={tokenMint}
            onChangeText={setTokenMint}
            mode="outlined"
          />
        )}

        <Button
          mode="contained"
          onPress={handleCreateOfflineTransaction}
        >
          Create Offline Transaction
        </Button>

        <Button
          mode="outlined"
          onPress={handleImportTransaction}
        >
          Import Transaction
        </Button>

        {savedTransactions.length > 0 && (
          <View style={{ marginTop: 24 }}>
            <AppText variant="titleMedium">Saved Transactions</AppText>
            {savedTransactions.map((tx) => (
              <View
                key={tx.id}
                style={{
                  padding: 16,
                  borderRadius: 8,
                  backgroundColor: '#f5f5f5',
                  marginTop: 8
                }}
              >
                <AppText>To: {tx.recipient}</AppText>
                <AppText>Amount: {tx.amount}</AppText>
                <AppText>Type: {tx.assetType}</AppText>
                {tx.tokenMint && (
                  <AppText>Token: {tx.tokenMint}</AppText>
                )}
                <Button
                  mode="text"
                  onPress={() => handleExportTransaction(tx.packagedData)}
                >
                  Export
                </Button>
              </View>
            ))}
          </View>
        )}
      </View>
    </AppView>
  );
}