import React, { useState } from 'react';
import { View } from 'react-native';
import { Button } from 'react-native-paper';
import { QRDisplay } from './qr-display';
import { QRScanner } from './qr-scanner';

interface QRConnectionProps {
  connectionData: any;
  onDataReceived: (data: any) => void;
}

export enum QRMode {
  None,
  Display,
  Scan,
}

export function QRConnection({ connectionData, onDataReceived }: QRConnectionProps) {
  const [mode, setMode] = useState<QRMode>(QRMode.None);

  const handleScan = (data: any) => {
    onDataReceived(data);
    setMode(QRMode.None);
  };

  const handleClose = () => {
    setMode(QRMode.None);
  };

  if (mode === QRMode.Display) {
    return <QRDisplay data={connectionData} onClose={handleClose} />;
  }

  if (mode === QRMode.Scan) {
    return <QRScanner onScan={handleScan} onClose={handleClose} />;
  }

  return (
    <View>
      <Button
        mode="contained"
        onPress={() => setMode(QRMode.Display)}
        style={{ marginBottom: 16 }}
      >
        Show QR Code
      </Button>
      <Button
        mode="outlined"
        onPress={() => setMode(QRMode.Scan)}
      >
        Scan QR Code
      </Button>
    </View>
  );
}