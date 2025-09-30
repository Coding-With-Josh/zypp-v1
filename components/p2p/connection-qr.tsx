import React from 'react';
import { View } from 'react-native';
import { Text } from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';

interface ConnectionQRProps {
  data: {
    type: 'peer' | 'transaction';
    id: string;
    key?: string;
    metadata?: any;
  };
  size?: number;
}

export function ConnectionQR({ data, size = 200 }: ConnectionQRProps) {
  const qrData = JSON.stringify(data);

  return (
    <View style={{ alignItems: 'center' }}>
      <QRCode
        value={qrData}
        size={size}
        backgroundColor="white"
        color="black"
      />
      <Text style={{ marginTop: 16 }}>Scan to connect</Text>
    </View>
  );
}