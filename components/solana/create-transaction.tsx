import { PublicKey } from '@solana/web3.js';
import { useCallback, useState } from 'react';
import { Button, HelperText, TextInput } from 'react-native-paper';
import { AppView } from '../app-view';
import { useLocalTokenState } from './use-local-token-state';
import { AssetType, useTransactionDrafting } from './use-transaction-drafting';

interface CreateTransactionProps {
  onComplete?: (draftId: string) => void;
  assetType?: AssetType;
  defaultAmount?: number;
  defaultRecipient?: string;
}

export const CreateTransaction = ({ 
  onComplete,
  assetType = 'SOL',
  defaultAmount,
  defaultRecipient 
}: CreateTransactionProps) => {
  const { createDraft, validateDraft, executeDraft } = useTransactionDrafting();
  const { balances } = useLocalTokenState();
  const [recipient, setRecipient] = useState(defaultRecipient || '');
  const [amount, setAmount] = useState(defaultAmount?.toString() || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleCreate = useCallback(async () => {
    setError(null);
    setLoading(true);

    try {
      // Validate recipient
      let recipientPubkey: string;
      try {
        recipientPubkey = new PublicKey(recipient).toString();
      } catch {
        throw new Error('Invalid recipient address');
      }

      // Validate amount
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        throw new Error('Invalid amount');
      }

      // Check balance
      const balance = balances[assetType === 'SOL' ? 'SOL' : recipient];
      if (!balance || balance.availableBalance < parsedAmount) {
        throw new Error('Insufficient balance');
      }

      // Create the draft
      const draft = await createDraft(
        assetType,
        recipientPubkey,
        parsedAmount
      );

      // Validate it
      const isValid = await validateDraft();
      if (!isValid) {
        throw new Error('Transaction validation failed');
      }

      // Execute if valid
      await executeDraft();

      // Notify completion
      onComplete?.(draft.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create transaction');
    } finally {
      setLoading(false);
    }
  }, [recipient, amount, assetType, createDraft, validateDraft, executeDraft, onComplete, balances]);

  const availableBalance = balances[assetType === 'SOL' ? 'SOL' : recipient]?.availableBalance || 0;

  return (
    <AppView>
      <TextInput
        label="Recipient Address"
        value={recipient}
        onChangeText={setRecipient}
        autoCapitalize="none"
        autoCorrect={false}
        disabled={loading}
      />
      <HelperText type="error" visible={!!error}>
        {error}
      </HelperText>

      <TextInput
        label={`Amount (${assetType})`}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        disabled={loading}
      />
      <HelperText type="info" visible={true}>
        Available Balance: {availableBalance} {assetType}
      </HelperText>

      <Button
        mode="contained"
        onPress={handleCreate}
        loading={loading}
        disabled={loading || !recipient || !amount}
      >
        Send {assetType}
      </Button>
    </AppView>
  );
}