import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Modal, Portal, useTheme } from 'react-native-paper';
import { AppView } from '../app-view';
import { CreateTransaction } from './create-transaction';
import { TransactionHistory } from './transaction-history';
import { useLocalTokenState } from './use-local-token-state';
import { useWalletUi } from './use-wallet-ui';

export function TransactionScreen() {
  const theme = useTheme();
  const { publicKey } = useWalletUi();
  const { balances } = useLocalTokenState();
  const [showSendModal, setShowSendModal] = useState(false);

  // Safe balance handling with proper type checking
  const availableBalance = React.useMemo(() => {
    if (!balances || !balances.SOL || typeof balances.SOL.availableBalance !== 'number') {
      return 0;
    }
    return balances.SOL.availableBalance;
  }, [balances]);

  return (
    <AppView>
      {publicKey && (
        <View style={{ padding: 16 }}>
          <Button
            mode="contained"
            onPress={() => setShowSendModal(true)}
            style={{ marginBottom: 16 }}
            icon="send"
          >
            Send SOL ({availableBalance.toFixed(4)} available)
          </Button>
        </View>
      )}

      <TransactionHistory />

      <Portal>
        <Modal
          visible={showSendModal}
          onDismiss={() => setShowSendModal(false)}
          contentContainerStyle={{
            backgroundColor: theme.colors.surface,
            padding: 20,
            margin: 20,
            borderRadius: 8,
          }}
        >
          <CreateTransaction
            onComplete={() => {
              setShowSendModal(false);
            }}
          />
        </Modal>
      </Portal>
    </AppView>
  );
}