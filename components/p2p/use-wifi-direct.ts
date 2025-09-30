import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useState } from 'react';
// Types for the native module
interface WifiP2pDevice {
  deviceAddress: string;
  deviceName: string;
  isGroupOwner: boolean;
  status: number;
}

interface WifiP2pDeviceList {
  deviceList: WifiP2pDevice[];
}

interface WifiP2pInfo {
  groupOwnerAddress: string;
  isGroupOwner: boolean;
  isGroupFormed: boolean;
}

enum WifiDirectState {
  DISABLED = 0,
  ENABLED = 1,
  ENABLING = 2,
  DISABLING = 3
}

// Mock WifiP2p for development - will be replaced by native module
const WifiP2p = {
  initialize: async () => {},
  discoverPeers: async () => {},
  stopDiscoverPeers: async () => {},
  connect: async (address: string) => {},
  disconnect: async () => {},
  removeGroup: async () => {},
  onConnectionInfoAvailable: (callback: (info: WifiP2pInfo) => void) => {},
  onPeersAvailable: (callback: (list: WifiP2pDeviceList) => void) => {},
  onWifiStateChanged: (callback: (state: WifiDirectState) => void) => {},
};

import { Platform } from 'react-native';

export interface WiFiDirectPeer {
  deviceAddress: string;
  deviceName: string;
  isGroupOwner: boolean;
  isConnected: boolean;
}

export interface UseWiFiDirectResult {
  isEnabled: boolean;
  isDiscovering: boolean;
  peers: WiFiDirectPeer[];
  selectedPeer: WiFiDirectPeer | null;
  connectionInfo: WifiP2pInfo | null;
  error: string | null;
  initialize: () => Promise<void>;
  startDiscovery: () => Promise<void>;
  stopDiscovery: () => Promise<void>;
  connectToPeer: (deviceAddress: string) => Promise<void>;
  disconnectFromPeer: () => Promise<void>;
  sendData: (data: string) => Promise<void>;
}

export function useWiFiDirect(): UseWiFiDirectResult {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [peers, setPeers] = useState<WiFiDirectPeer[]>([]);
  const [selectedPeer, setSelectedPeer] = useState<WiFiDirectPeer | null>(null);
  const [connectionInfo, setConnectionInfo] = useState<WifiP2pInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize WiFi Direct
  const initialize = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setError('WiFi Direct is only supported on Android');
      return;
    }

    try {
      // Initialize the module
      await WifiP2p.initialize();
      
      // Check if WiFi is enabled
      const state = await NetInfo.fetch();
      setIsEnabled(state.isConnected ?? false);

      // Set up event listeners
      WifiP2p.onConnectionInfoAvailable((info: WifiP2pInfo) => {
        setConnectionInfo(info);
      });

      WifiP2p.onPeersAvailable((deviceList: WifiP2pDeviceList) => {
        const newPeers = deviceList.deviceList.map((device: WifiP2pDevice) => ({
          deviceAddress: device.deviceAddress,
          deviceName: device.deviceName,
          isGroupOwner: device.isGroupOwner,
          isConnected: device.status === 0 // 0 is connected in the native module
        }));
        setPeers(newPeers);
      });

      // Listen for WiFi state changes
      WifiP2p.onWifiStateChanged((state: WifiDirectState) => {
        setIsEnabled(state === WifiDirectState.ENABLED);
      });

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize WiFi Direct');
    }
  }, []);

  // Start peer discovery
  const startDiscovery = useCallback(async () => {
    try {
      setError(null);
      setIsDiscovering(true);
      await WifiP2p.discoverPeers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start discovery');
      setIsDiscovering(false);
    }
  }, []);

  // Stop peer discovery
  const stopDiscovery = useCallback(async () => {
    try {
      setError(null);
      await WifiP2p.stopDiscoverPeers();
      setIsDiscovering(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop discovery');
    }
  }, []);

  // Connect to a peer
  const connectToPeer = useCallback(async (deviceAddress: string) => {
    try {
      setError(null);
      await WifiP2p.connect(deviceAddress);
      const peer = peers.find(p => p.deviceAddress === deviceAddress);
      if (peer) {
        setSelectedPeer(peer);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to peer');
    }
  }, [peers]);

  // Disconnect from current peer
  const disconnectFromPeer = useCallback(async () => {
    try {
      setError(null);
      await WifiP2p.disconnect();
      setSelectedPeer(null);
      setConnectionInfo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect');
    }
  }, []);

  // Send data to connected peer
  const sendData = useCallback(async (data: string) => {
    if (!connectionInfo || !selectedPeer) {
      setError('No active connection');
      return;
    }

    try {
      setError(null);
      // TODO: Implement actual data transfer using socket connection
      // This will be implemented in the next phase with the secure transfer protocol
      throw new Error('Data transfer not yet implemented');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send data');
    }
  }, [connectionInfo, selectedPeer]);

  // Cleanup on unmount
  useEffect(() => {
    initialize();
    return () => {
      WifiP2p.removeGroup();
      // Clean up other event listeners here
    };
  }, [initialize]);

  return {
    isEnabled,
    isDiscovering,
    peers,
    selectedPeer,
    connectionInfo,
    error,
    initialize,
    startDiscovery,
    stopDiscovery,
    connectToPeer,
    disconnectFromPeer,
    sendData,
  };
}