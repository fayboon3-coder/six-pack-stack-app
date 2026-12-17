import React, { useEffect } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../src/lib/theme';
import { track } from '../src/lib/track';
import AbsPath from '../src/components/AbsPath';

const LOGO = require('../assets/logo-b.png');
const FACES = [require('../assets/img/pay/gerardo-b.jpg'), require('../assets/img/pay/robert-b.jpg'), require('../assets/img/pay/james-b.jpg')];

/** The front door: the question, the abs date card with the day hidden, then find my date or log in. */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  useEffect(() => { track('welcome_view', {}, { once: true }); }, []);
  const d = new Date(); d.setDate(d.getDate() + 84);
  const mon = d.toLocaleDateString('en-US', { month: 'long' });
  return (
    <LinearGradient colors={['#0f1630', '#141c33', '#1a2245']} style={{ flex: 1 }}>
      <View style={[st.wrap, { flex: 1, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <View style={st.brand}>
          <Image source={LOGO} style={{ width: 34, height: 34, borderRadius: 9 }} accessibilityIgnoresInvertColors />
          <Text style={st.word}>Six-Pack Stack</Text>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', gap: 22 }}>
          <Text style={st.h1} accessibilityRole="header">When will you see your <Text style={{ color: '#ff6a5f' }}>abs?</Text></Text>
          <AbsPath date={`${mon} ?`} weeks={12} width={Math.min(width, 520) - 40} />
          <Text style={st.sub}>7 quick questions. Get your abs date and the 12-week plan that gets you there.</Text>
        </View>

        <View style={{ gap: 12 }}>
          <Pressable accessibilityRole="button" onPress={() => { track('welcome_pick', { want: 'plan' }); router.push('/quiz'); }} style={({ pressed }) => [st.btn, pressed && { transform: [{ scale: 0.985 }] }]}>
            <Text style={st.btnT}>Find my abs date  →</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/sign-in')} style={st.ghost}>
            <Text style={st.ghostT}>I already have an account</Text>
          </Pressable>
          <View style={st.proof}>
            <View style={{ flexDirection: 'row' }}>
              {FACES.map((f, k) => <Image key={k} source={f} style={[st.face, k > 0 && { marginLeft: -10 }]} accessibilityIgnoresInvertColors />)}
            </View>
            <Text style={st.proofT}>Built by Boon Fay (225 → 175 lbs) and the plan behind these guys' results</Text>
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

const st = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'center' },
  word: { fontFamily: F.black, fontSize: 18, color: '#fff', letterSpacing: -0.3 },
  h1: { fontFamily: F.black, fontSize: 40, lineHeight: 43, letterSpacing: -1.4, color: '#fff', textAlign: 'center' },
  sub: { fontFamily: F.semi, fontSize: 16.5, lineHeight: 24, color: '#c7cde0', textAlign: 'center', paddingHorizontal: 8 },
  btn: { height: 60, borderRadius: 30, backgroundColor: '#d0362f', alignItems: 'center', justifyContent: 'center', shadowColor: '#d0362f', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  btnT: { fontFamily: F.black, fontSize: 19, color: '#fff' },
  ghost: { height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  ghostT: { fontFamily: F.bold, fontSize: 16, color: '#fff' },
  proof: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4, paddingHorizontal: 4 },
  face: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: '#141c33' },
  proofT: { flex: 1, fontFamily: F.semi, fontSize: 12.5, lineHeight: 17, color: '#9aa3bd' },
});
