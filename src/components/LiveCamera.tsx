import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { E, F } from '../lib/theme';

export type LiveCameraHandle = { snap: () => Promise<string | null> };

/** Full-screen camera for food: takes photos, and reads barcodes when `barcode` is on. The web version lives in LiveCamera.web.tsx. */
const LiveCamera = forwardRef<LiveCameraHandle, { barcode?: boolean; onCode?: (code: string) => void; torch?: boolean }>(function LiveCamera({ barcode, onCode, torch }, ref) {
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const last = useRef('');
  useEffect(() => { if (perm && !perm.granted && perm.canAskAgain) ask(); }, [perm?.granted]);
  useEffect(() => { if (!barcode) last.current = ''; }, [barcode]);
  useImperativeHandle(ref, () => ({
    snap: async () => {
      if (!cam.current || !ready) return null;
      try { const p = await cam.current.takePictureAsync({ quality: 0.7, shutterSound: false }); return p?.uri || null; } catch { return null; }
    },
  }), [ready]);
  if (!perm) return <View style={st.fill} />;
  if (!perm.granted) return (
    <View style={[st.fill, { alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }]}>
      <Text style={st.t}>Camera is off for this app</Text>
      <Text style={st.s}>Turn it on to snap meals and scan barcodes. You can still pick a photo or search.</Text>
      {perm.canAskAgain && <Pressable accessibilityRole="button" onPress={ask} style={st.btn}><Text style={st.btnT}>Allow camera</Text></Pressable>}
    </View>
  );
  return (
    <CameraView ref={cam} style={st.fill} facing="back" enableTorch={!!torch} onCameraReady={() => setReady(true)}
      barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
      onBarcodeScanned={barcode && onCode ? ({ data }) => { if (data && data !== last.current) { last.current = data; onCode(data); } } : undefined} />
  );
});
export default LiveCamera;

const st = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, backgroundColor: '#0b0f1c' } as any,
  t: { fontFamily: F.xbold, fontSize: 18, color: '#fff', textAlign: 'center' },
  s: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  btn: { height: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  btnT: { fontFamily: F.bold, fontSize: 15, color: '#000' },
});
