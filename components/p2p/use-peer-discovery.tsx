import { useCallback, useEffect, useState } from 'react';

interface PeerConnection {
  id: string;
  type: 'wifi-direct' | 'bluetooth' | 'relay';
  name: string;
  address?: string;
  rssi?: number;
}

interface PeerMessage {
  type: 'connect' | 'disconnect' | 'data';
  peerId: string;
  data?: any;
}

export function usePeerDiscovery() {
  const [scanning, setScanning] = useState(false);
  const [peers, setPeers] = useState<PeerConnection[]>([]);
  const [connectedPeers, setConnectedPeers] = useState<PeerConnection[]>([]);
  const [error, setError] = useState<Error | null>(null);

  // For now, we'll mock the peer discovery
  // TODO: Implement actual peer discovery when native modules are ready
  const startScanning = useCallback(() => {
    setScanning(true);
    // Mock finding some peers
    setTimeout(() => {
      setPeers([
        {
          id: 'mock-1',
          type: 'wifi-direct',
          name: 'Nearby Device 1',
          rssi: -50
        }
      ]);
    }, 1000);
  }, []);

  const stopScanning = useCallback(() => {
    setScanning(false);
  }, []);

  const connectToPeer = useCallback(async (peer: PeerConnection) => {
    try {
      // Mock connection
      setConnectedPeers(current => [...current, peer]);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to connect to peer'));
      return false;
    }
  }, []);

  const disconnectFromPeer = useCallback(async (peerId: string) => {
    setConnectedPeers(current => current.filter(p => p.id !== peerId));
  }, []);

  const sendToPeer = useCallback(async (peerId: string, data: any) => {
    const peer = connectedPeers.find(p => p.id === peerId);
    if (!peer) throw new Error('Peer not connected');

    // Mock sending data
    console.log('Sending to peer:', peerId, data);
    return true;
  }, [connectedPeers]);

  // Clean up connections when component unmounts
  useEffect(() => {
    return () => {
      connectedPeers.forEach(peer => {
        disconnectFromPeer(peer.id);
      });
    };
  }, [connectedPeers, disconnectFromPeer]);

  return {
    scanning,
    peers,
    connectedPeers,
    error,
    startScanning,
    stopScanning,
    connectToPeer,
    disconnectFromPeer,
    sendToPeer
  };
}