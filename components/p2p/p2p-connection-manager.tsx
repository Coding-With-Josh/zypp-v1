import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, List, Text, useTheme } from 'react-native-paper';
import { useWiFiDirect } from './use-wifi-direct';

interface P2PConnectionManagerProps {
  onConnect?: (peerAddress: string) => void;
  onDisconnect?: () => void;
  onError?: (error: string) => void;
}

export function P2PConnectionManager({
  onConnect,
  onDisconnect,
  onError,
}: P2PConnectionManagerProps) {
  const theme = useTheme();
  const [isSearching, setIsSearching] = useState(false);
  const {
    isEnabled,
    isDiscovering,
    peers,
    selectedPeer,
    error,
    initialize,
    startDiscovery,
    stopDiscovery,
    connectToPeer,
    disconnectFromPeer,
  } = useWiFiDirect();

  const handleStartSearch = useCallback(async () => {
    try {
      setIsSearching(true);
      await initialize();
      await startDiscovery();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to start search';
      onError?.(errorMessage);
    }
  }, [initialize, startDiscovery, onError]);

  const handleStopSearch = useCallback(async () => {
    try {
      await stopDiscovery();
      setIsSearching(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to stop search';
      onError?.(errorMessage);
    }
  }, [stopDiscovery, onError]);

  const handleConnect = useCallback(async (deviceAddress: string) => {
    try {
      await connectToPeer(deviceAddress);
      onConnect?.(deviceAddress);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to connect';
      onError?.(errorMessage);
    }
  }, [connectToPeer, onConnect, onError]);

  const handleDisconnect = useCallback(async () => {
    try {
      await disconnectFromPeer();
      onDisconnect?.();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to disconnect';
      onError?.(errorMessage);
    }
  }, [disconnectFromPeer, onDisconnect, onError]);

  if (!isEnabled) {
    return (
      <View style={styles.container}>
        <Text style={styles.warning}>
          WiFi Direct is not available. Please enable WiFi and try again.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error && (
        <Text style={[styles.error, { color: theme.colors.error }]}>
          {error}
        </Text>
      )}

      <Button
        mode="contained"
        onPress={isSearching ? handleStopSearch : handleStartSearch}
        loading={isDiscovering}
        style={styles.searchButton}
      >
        {isSearching ? 'Stop Searching' : 'Search for Devices'}
      </Button>

      <ScrollView style={styles.peerList}>
        {peers.map((peer) => (
          <List.Item
            key={peer.deviceAddress}
            title={peer.deviceName || 'Unknown Device'}
            description={peer.deviceAddress}
            left={props => <List.Icon {...props} icon="devices" />}
            right={props => (
              <Button
                {...props}
                mode={peer.isConnected ? "outlined" : "contained"}
                onPress={() => 
                  peer.isConnected 
                    ? handleDisconnect()
                    : handleConnect(peer.deviceAddress)
                }
              >
                {peer.isConnected ? 'Disconnect' : 'Connect'}
              </Button>
            )}
          />
        ))}

        {isSearching && peers.length === 0 && (
          <Text style={styles.emptyMessage}>
            Searching for nearby devices...
          </Text>
        )}

        {!isSearching && peers.length === 0 && (
          <Text style={styles.emptyMessage}>
            No devices found. Tap 'Search' to start looking for peers.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  warning: {
    textAlign: 'center',
    marginVertical: 16,
  },
  error: {
    marginBottom: 16,
    textAlign: 'center',
  },
  searchButton: {
    marginBottom: 16,
  },
  peerList: {
    flex: 1,
  },
  emptyMessage: {
    textAlign: 'center',
    marginTop: 32,
    opacity: 0.7,
  },
});