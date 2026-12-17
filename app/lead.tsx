import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { readHandoff } from '../src/lib/handoff';
import * as Linking from 'expo-linking';
import { COACHING_URL } from '../src/lib/access';
import { C, F } from '../src/lib/theme';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { BackIcon, CheckIcon } from '../src/components/icons';
import { captureLead, readLead, Want } from '../src/lib/lead';
import Backdrop from '../src/components/Backdrop';
import { goBack } from '../src/lib/nav';

const COPY: Record<Want, { k: string; h: string; sub: string; cta: string; next: string }> = {
  plan: { k: 'Your 12-week plan · 2 weeks free', h: 'Where should I send your plan?', sub: 'Next: a 2-minute quiz, then your plan is built from your answers.', cta: 'Build my plan', next: '/quiz' },
  btl: { k: 'Beyond the Label', h: 'Where should I send it?', sub: "You'll see everything inside Beyond the Label next.", cta: 'Show me', next: '/btl' },
  sub: { k: 'Six-Pack Stack · 2 weeks free', h: 'Where should I send your plan?', sub: 'Next: a 2-minute quiz, then your 12-week plan is built from your answers.', cta: 'Build my plan', next: '/quiz' },
  coaching: { k: '1:1 coaching', h: 'Where should I send the details?', sub: "Next: everything you get with 1:1 coaching, and the Abs or It's Free guarantee.", cta: 'Show me', next: 'coaching' },
};

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One screen between "what are you here for" and the path: name + email, straight into Boon's emails. */
export default function LeadScreen() {
  const { want: w } = useLocalSearchParams<{ want?: string }>();
  const want: Want = w === 'coaching' || w === 'sub' ? w : 'plan';
  const c = COPY[want];
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [src, setSrc] = useState<string | undefined>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const skips = want === 'plan' || want === 'sub';
  // Came from the Stack Score with a name and email: never show this screen, not even for a split second.
  const [auto, setAuto] = useState(() => { const h = readHandoff(); return skips && !!h?.email && EMAIL_OK.test(h.email); });

  useEffect(() => {
    let s0: string | undefined;
    const ready = Linking.getInitialURL().then((u) => { const s = u ? Linking.parse(u).queryParams?.src : undefined; if (s) { s0 = String(s).slice(0, 80); setSrc(s0); } }).catch(() => {});
    readLead().then(async (l) => {
      const h = readHandoff();
      const fromScore = !!(h?.email && EMAIL_OK.test(h.email)); // first name is optional on the Stack Score
      const known = !!(l?.email && EMAIL_OK.test(l.email));
      // They already gave their name and email (on the Stack Score, or here before): go straight to the quiz.
      if (skips && (fromScore || known)) {
        setAuto(true); await ready;
        if (fromScore) {
          const e = h!.email!.trim().toLowerCase();
          // Tag them in Kit as an app lead (the Stack Score sign-up is a different form), unless this exact lead is already saved.
          if (!known || l!.email !== e || l!.want !== want) await captureLead({ first_name: (h!.name || '').trim(), email: e, want, src: s0 || l?.src });
        }
        router.replace({ pathname: '/quiz' as any, params: s0 ? { src: s0 } : {} }); // name and email stay on the device, never in the link
        return;
      }
      setAuto(false);
      if (l) { setName(l.first_name); setEmail(l.email); return; }
      if (h?.email) setEmail(h.email); if (h?.name) setName(h.name);
    });
  }, []);

  const go = async () => {
    setErr('');
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setErr('Enter a valid email.');
    setBusy(true);
    await captureLead({ first_name: name.trim(), email: e, want, src });
    setBusy(false);
    if (c.next === 'coaching') return router.replace('/coaching');
    router.replace({ pathname: c.next as any, params: src ? { src } : {} }); // name and email are saved by captureLead, never put in the link
  };

  if (auto) return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}><Backdrop /></SafeAreaView>;

  return (
    <View style={{ flex: 1, backgroundColor: '#f3f4f8' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={['#0f1630', '#141c33', '#1a2245']} style={st.hero}>
            <SafeAreaView edges={['top']} style={st.narrow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => goBack(router, '/welcome')} hitSlop={10} style={{ width: 40, height: 40, justifyContent: 'center' }}>
                <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M15 5.5L8.5 12l6.5 6.5" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
              </Pressable>
              <Text style={st.k}>{c.k}</Text>
              <Text style={st.h}>{c.h}</Text>
              <Text style={st.sub}>{c.sub}</Text>
            </SafeAreaView>
          </LinearGradient>
          <View style={[st.narrow, { marginTop: -26 }]}>
            <View style={st.card}>
              <TextInput accessibilityLabel="First name (optional)" value={name} onChangeText={setName} placeholder="First name (optional)" placeholderTextColor="#8a92a8"
                style={st.input} autoComplete="given-name" textContentType="givenName" returnKeyType="next" />
              <TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor="#8a92a8"
                style={st.input} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="go" onSubmitEditing={go} />
              {!!err && <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text>}
              <Pressable accessibilityRole="button" onPress={go} disabled={busy} style={({ pressed }) => [st.cta, (pressed || busy) && { opacity: 0.85 }]}>
                <Text style={st.ctaT}>{busy ? 'One sec…' : `${c.cta}  →`}</Text>
              </Pressable>
              <Text style={st.fine}>I'll email you tips and offers. Unsubscribe anytime. No spam, no selling your email.</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { paddingBottom: 48, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  narrow: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, gap: 10 },
  k: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', color: '#7ff0b5', marginTop: 6 },
  h: { fontFamily: F.black, fontSize: 32, lineHeight: 36, color: '#fff', letterSpacing: -0.8 },
  sub: { fontFamily: F.semi, fontSize: 15.5, lineHeight: 22, color: '#c7cde0' },
  card: { backgroundColor: '#fff', borderRadius: 26, padding: 20, gap: 12, shadowColor: '#141c33', shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 3 },
  input: { height: 58, borderRadius: 16, backgroundColor: '#f3f4f8', borderWidth: 1.5, borderColor: '#e3e6ee', color: C.ink, fontFamily: F.semi, fontSize: 17, paddingHorizontal: 16 },
  cta: { height: 60, borderRadius: 30, backgroundColor: '#d0362f', alignItems: 'center', justifyContent: 'center', marginTop: 4, shadowColor: '#d0362f', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  ctaT: { fontFamily: F.black, fontSize: 18, color: '#fff' },
  bonus: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  bonusText: { flex: 1, fontFamily: F.bold, fontSize: 14, color: C.ink },
  err: { fontFamily: F.bold, fontSize: 14, color: C.red },
  fine: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: '#6d7894', textAlign: 'center' },
});
