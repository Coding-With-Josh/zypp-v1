import { useCallback, useRef } from 'react';
import { P2PTransferProtocol, TransferEnvelope, TransferPayload } from './p2p-transfer-protocol';
import { useWiFiDirect } from './use-wifi-direct';

export interface UseP2PTransferOptions {
  onReceive?: (payload: TransferPayload) => void;
  onError?: (error: Error) => void;
}

export function useP2PTransfer(options: UseP2PTransferOptions = {}) {
  const { onReceive, onError } = options;
  const protocolRef = useRef<P2PTransferProtocol | undefined>(undefined);
  const { selectedPeer, connectionInfo, sendData } = useWiFiDirect();

  // Initialize or get protocol instance
  const getProtocol = useCallback(() => {
    if (!protocolRef.current) {
      protocolRef.current = new P2PTransferProtocol();
    }
    return protocolRef.current;
  }, []);

  // Send data to connected peer
  const sendToConnectedPeer = useCallback(async (
    data: any,
    type: TransferEnvelope['type'] = 'TRANSACTION'
  ) => {
    try {
      if (!selectedPeer || !connectionInfo) {
        throw new Error('No active P2P connection');
      }

      const protocol = getProtocol();
      
      // Create the secure envelope
      const envelope = await protocol.createEnvelope(
        data,
        selectedPeer.deviceAddress,
        type
      );

      // Send the envelope as a JSON string
      await sendData(JSON.stringify(envelope));
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Failed to send data');
      onError?.(err);
      throw err;
    }
  }, [selectedPeer, connectionInfo, sendData, getProtocol, onError]);

  // Handle received data
  const handleReceivedData = useCallback(async (rawData: string) => {
    try {
      const protocol = getProtocol();
      
      // Parse the envelope
      const envelope: TransferEnvelope = JSON.parse(rawData);
      
      // Decrypt and verify the payload
      const payload = await protocol.decryptEnvelope(envelope);
      
      // Call the onReceive callback
      onReceive?.(payload);
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Failed to process received data');
      onError?.(err);
    }
  }, [getProtocol, onReceive, onError]);

  return {
    isConnected: Boolean(selectedPeer && connectionInfo),
    publicKey: getProtocol().getPublicKey(),
    sendData: sendToConnectedPeer,
    handleReceivedData,
  };
}