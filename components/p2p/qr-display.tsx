import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';

interface QRDisplayProps {
  data: any;
  onClose: () => void;
}

export function QRDisplay({ data, onClose }: QRDisplayProps) {
  const qrData = JSON.stringify(data);

  return (
    <View style={styles.container}>
      <View style={styles.qrContainer}>
        <QRCode
          value={qrData}
          size={250}
          color="black"
          backgroundColor="white"
        />
      </View>
      <Text style={styles.instruction}>
        Show this QR code to the person you want to connect with
      </Text>
      <Button 
        mode="contained"
        onPress={onClose}
        style={styles.closeButton}
      >
        Close
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 16,
  },
  qrContainer: {
    padding: 16,
    backgroundColor: 'white',
    borderRadius: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  instruction: {
    marginTop: 24,
    marginBottom: 32,
    textAlign: 'center',
    fontSize: 16,
  },
  closeButton: {
    minWidth: 120,
  },
});