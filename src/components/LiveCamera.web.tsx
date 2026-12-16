import React, { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { F } from '../lib/theme';

export type LiveCameraHandle = { snap: () => Promise<string | null> };

/** Web: no live camera here. Photos come from the gallery button, barcodes are typed in. */
const LiveCamera = forwardRef<LiveCameraHandle, { barcode?: boolean; onCode?: (code: string) => void; torch?: boolean }>(function LiveCamera({ barcode }, ref) {
  useImperativeHandle(ref, () => ({ snap: async () => null }), []);
  return (
    <View style={st.fill}>
      {barcode ? (
        <Svg width={72} height={48} viewBox="0 0 24 16"><Path d="M2 1v14M5 1v14M8 1v14M12 1v14M14 1v14M18 1v14M21 1v14" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" /></Svg>
      ) : (
        <Svg width={56} height={56} viewBox="0 0 24 24"><Path d="M3 9a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" stroke="#fff" strokeWidth={1.6} fill="none" strokeLinejoin="round" /><Circle cx={12} cy={13} r={3.5} stroke="#fff" strokeWidth={1.6} fill="none" /></Svg>
      )}
      <Text style={st.t}>{barcode ? 'Type the barcode number below' : 'Tap the shutter to pick a photo'}</Text>
      <Text style={st.s}>The live camera works in the iPhone app.</Text>
    </View>
  );
});
export default LiveCamera;

const st = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, backgroundColor: '#0b0f1c', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 } as any,
  t: { fontFamily: F.xbold, fontSize: 17, color: '#fff', textAlign: 'center' },
  s: { fontFamily: F.medium, fontSize: 14, color: 'rgba(255,255,255,0.75)', textAlign: 'center' },
});
