import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { E, F } from '../src/lib/dark';
import LiveCamera, { type LiveCameraHandle } from '../src/components/LiveCamera';
import FoodSheet, { type SheetFood } from '../src/components/FoodSheet';
import { addFood, SLOTS, SLOT_NAME, sized, slotNow, type MealSlot } from '../src/lib/food';
import { logLabel, logPhoto } from '../src/lib/foodJobs';
import { lookupBarcode, supplementMatch } from '../src/lib/scan';
import { isoDate } from '../src/lib/logs';
import { AI_CONSENT_KEY, AI_CONSENT_TEXT } from '../src/lib/askboon';
import { PRIVACY_URL } from '../src/lib/access';
import { track } from '../src/lib/track';

type Mode = 'scan' | 'barcode' | 'label';
const MODES: { k: Mode | 'search'; t: string }[] = [{ k: 'scan', t: 'Scan' }, { k: 'barcode', t: 'Barcode' }, { k: 'label', t: 'Label' }, { k: 'search', t: 'Search' }];

/**
 * The camera: snap a meal (Scan), read a barcode, or snap a nutrition label. Photos go straight into the
 * log as "Analyzing food…" and fill in on their own, so you're back on your day in one tap.
 */
export default function Scan() {
  const router = useRouter();
  const p = useLocalSearchParams<{ meal?: string; d?: string; mode?: string }>();
  const day = p.d || isoDate();
  const [meal, setMeal] = useState<MealSlot>((SLOTS as string[]).includes(String(p.meal)) ? (p.meal as MealSlot) : slotNow());
  const [mode, setMode] = useState<Mode>(p.mode === 'barcode' || p.mode === 'label' ? p.mode : 'scan');
  const [picker, setPicker] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [typing, setTyping] = useState(Platform.OS === 'web');
  const [product, setProduct] = useState<(SheetFood & { verdict?: string | null }) | null>(null);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [ask, setAsk] = useState<null | (() => void)>(null);
  const cam = useRef<LiveCameraHandle>(null);

  useEffect(() => { AsyncStorage.getItem(AI_CONSENT_KEY).then((v) => setConsent(v === 'yes' || process.env.EXPO_PUBLIC_DEMO === '1')).catch(() => setConsent(false)); }, []);

  const backToDay = () => router.dismissTo({ pathname: '/food', params: { d: day } });

  /** Photos are read by Stack (an AI): ask once before the first one. */
  const withConsent = (go: () => void) => { if (consent) go(); else setAsk(() => go); };
  const agree = async () => {
    setConsent(true); track('ai_consent', { where: 'scan' });
    try { await AsyncStorage.setItem(AI_CONSENT_KEY, 'yes'); } catch {}
    const go = ask; setAsk(null); go?.();
  };

  const usePhoto = (uri: string) => withConsent(async () => {
    if (mode === 'label') await logLabel(uri, meal, day); else await logPhoto(uri, meal, day);
    backToDay();
  });

  const shutter = async () => {
    if (busy) return;
    if (Platform.OS === 'web') return gallery();
    setBusy(true);
    const uri = await cam.current?.snap();
    setBusy(false);
    if (uri) usePhoto(uri); else setMsg("The camera isn't ready yet. Try again in a second.");
  };

  const gallery = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!r.canceled && r.assets[0]) usePhoto(r.assets[0].uri);
  };

  const look = async (c: string) => {
    if (busy) return;
    setBusy(true); setMsg('');
    const hit = process.env.EXPO_PUBLIC_DEMO === '1'
      ? { name: 'Greek Nonfat Yogurt, Plain', brand: 'Fage', serving: '1 container (170 g)', per: 'serving' as const, kcal: 90, protein: 18, carbs: 5, fat: 0, image: undefined }
      : await lookupBarcode(c);
    setBusy(false);
    track('barcode_scan', { found: !!hit });
    if (!hit) { setMsg("Couldn't find that barcode. Snap the label instead and Stack will read it."); return; }
    const cats = String((hit as any).categories || '').toLowerCase();
    const sup = /supplement|vitamin|protein powder|creatine|pre-workout|sport/.test(cats);
    const v = sup ? supplementMatch(hit.name, `${hit.name} ${hit.brand || ''}`) : null;
    setProduct({
      name: hit.name, brand: hit.brand, serving: hit.serving, img: hit.image || null,
      per: { kcal: hit.kcal, protein: hit.protein, carbs: hit.carbs, fat: hit.fat, fiber: hit.fiber, sugar: hit.sugar, sodium: hit.sodium },
      note: [hit.per === '100g' ? 'Numbers are per 100 g (no serving size on file).' : null, v ? `Boon's verdict on ${v.name}: ${v.headline}` : null].filter(Boolean).join(' ') || null,
    });
  };

  const pick = (k: Mode | 'search') => {
    setMsg('');
    if (k === 'search') { router.replace({ pathname: '/add-food', params: { meal, d: day } }); return; }
    setMode(k);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <LiveCamera ref={cam} barcode={mode === 'barcode' && !product && !busy} onCode={look} torch={torch} />

      {/* Frame */}
      <View pointerEvents="none" style={[st.frame, mode === 'barcode' && st.frameWide]}>
        <View style={[st.c, st.tl]} /><View style={[st.c, st.tr]} /><View style={[st.c, st.bl]} /><View style={[st.c, st.br]} />
        {mode === 'barcode' && <View style={st.laser} />}
      </View>

      <SafeAreaView style={StyleSheet.absoluteFill} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={st.top}>
          <Pressable accessibilityRole="button" accessibilityLabel={torch ? 'Flash off' : 'Flash on'} onPress={() => setTorch(!torch)} style={st.round}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M13 2L4 14h7l-1 8 9-12h-7z" stroke="#fff" strokeWidth={2} fill={torch ? '#fff' : 'none'} strokeLinejoin="round" /></Svg>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Logging to ${SLOT_NAME[meal]}. Change meal`} onPress={() => setPicker(!picker)} style={st.mealB}>
            <Text style={st.mealT}>Log {SLOT_NAME[meal]}</Text>
            <Svg width={12} height={12} viewBox="0 0 24 24"><Path d="M6 9l6 6 6-6" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : backToDay())} style={st.round}>
            <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M6 6l12 12M18 6L6 18" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></Svg>
          </Pressable>
        </View>
        {picker && (
          <View style={st.menu}>
            {SLOTS.map((s) => (
              <Pressable key={s} accessibilityRole="button" onPress={() => { setMeal(s); setPicker(false); }} style={st.menuI}>
                <Text style={[st.menuT, s === meal && { color: E.red }]}>{SLOT_NAME[s]}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={{ flex: 1 }} />

        {!!msg && <View style={st.msg}><Text style={st.msgT}>{msg}</Text></View>}
        {mode === 'barcode' && typing && (
          <View style={st.codeRow}>
            <TextInput value={code} onChangeText={(t) => setCode(t.replace(/\D/g, ''))} placeholder="Barcode number" placeholderTextColor="rgba(255,255,255,0.55)"
              keyboardType="number-pad" style={st.codeIn} accessibilityLabel="Barcode number" onSubmitEditing={() => code.length >= 6 && look(code)} />
            <Pressable accessibilityRole="button" disabled={code.length < 6 || busy} onPress={() => look(code)} style={[st.codeGo, (code.length < 6 || busy) && { opacity: 0.5 }]}>
              {busy ? <ActivityIndicator color="#000" /> : <Text style={st.codeGoT}>Look up</Text>}
            </Pressable>
          </View>
        )}

        <View style={st.panel}>
          <View style={st.modes}>
            {MODES.map((m) => (
              <Pressable key={m.k} accessibilityRole="button" accessibilityState={{ selected: mode === m.k }} onPress={() => pick(m.k)} style={[st.mode, mode === m.k && st.modeOn]}>
                <ModeIcon k={m.k} on={mode === m.k} />
                <Text style={[st.modeT, mode === m.k && { color: '#000' }]}>{m.t}</Text>
              </Pressable>
            ))}
          </View>
          <View style={st.controls}>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose a photo" onPress={gallery} style={st.side}>
              <Svg width={22} height={22} viewBox="0 0 24 24"><Rect x={3} y={4} width={18} height={16} rx={3} stroke="#fff" strokeWidth={2} fill="none" /><Circle cx={9} cy={10} r={1.8} fill="#fff" /><Path d="M4 18l5-5 4 4 3-3 4 4" stroke="#fff" strokeWidth={2} fill="none" strokeLinejoin="round" /></Svg>
            </Pressable>
            {mode === 'barcode' ? (
              <View style={st.shutterWrap}>{busy ? <ActivityIndicator color="#fff" size="large" /> : <Text style={st.hint}>Point at the barcode</Text>}</View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={mode === 'label' ? 'Snap the label' : 'Snap your meal'} onPress={shutter} style={st.shutterWrap}>
                <View style={st.shutter}>{busy && <ActivityIndicator color={E.ink} />}</View>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Type a barcode number" onPress={() => { setMode('barcode'); setTyping(!typing); }} style={st.side}>
              <Svg width={22} height={22} viewBox="0 0 24 24"><Rect x={3} y={6} width={18} height={12} rx={2} stroke="#fff" strokeWidth={2} fill="none" /><Path d="M7 10h1M11 10h1M15 10h1M7 14h10" stroke="#fff" strokeWidth={2} strokeLinecap="round" /></Svg>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      {!!ask && (
        <View style={st.consentWrap}>
          <View style={st.consent}>
            <Text style={st.consentT}>Before Stack reads your photo</Text>
            <Text style={st.consentB}>{AI_CONSENT_TEXT}</Text>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Pressable accessibilityRole="button" onPress={agree} style={st.consentBtn}><Text style={st.consentBtnT}>OK, read it</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setAsk(null)}><Text style={st.link}>Not now</Text></Pressable>
              <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={st.link}>Privacy</Text>
            </View>
          </View>
        </View>
      )}

      <FoodSheet open={!!product} food={product} meal={meal} onClose={() => setProduct(null)}
        onSave={async (qty, slot, fixed) => {
          if (!product) return;
          if (fixed) product.per = fixed;
          await addFood({ name: product.name, brand: product.brand ?? null, ...sized(product.per, qty), img: product.img ?? null, serving: product.serving ?? null, qty, per: product.per, source: 'barcode', meal: slot }, day);
          track('food_logged', { source: 'barcode' });
          setProduct(null);
          backToDay();
        }} />
    </View>
  );
}

function ModeIcon({ k, on }: { k: Mode | 'search'; on: boolean }) {
  const c = on ? '#000' : '#fff';
  if (k === 'scan') return <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" stroke={c} strokeWidth={2} fill="none" strokeLinecap="round" /><Circle cx={12} cy={12} r={3.5} stroke={c} strokeWidth={2} fill="none" /></Svg>;
  if (k === 'barcode') return <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M4 6v12M7 6v12M10 6v12M14 6v12M17 6v12M20 6v12" stroke={c} strokeWidth={2} strokeLinecap="round" /></Svg>;
  if (k === 'label') return <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" stroke={c} strokeWidth={2} fill="none" strokeLinejoin="round" /><Circle cx={8} cy={8} r={1.6} fill={c} /></Svg>;
  return <Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={2} fill="none" /><Path d="M20 20l-4-4" stroke={c} strokeWidth={2} strokeLinecap="round" /></Svg>;
}

const W = 'rgba(255,255,255,0.95)';
const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  mealB: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)' },
  mealT: { fontFamily: F.bold, fontSize: 16, color: '#fff' },
  menu: { alignSelf: 'center', marginTop: 8, width: 200, borderRadius: 16, backgroundColor: '#0e1015', borderWidth: 1, borderColor: '#191c24', padding: 6 },
  menuI: { paddingVertical: 12, paddingHorizontal: 14 },
  menuT: { fontFamily: F.bold, fontSize: 16, color: E.ink },
  frame: { position: 'absolute', left: '10%', right: '10%', top: '18%', height: '42%' },
  frameWide: { top: '30%', height: '20%' },
  c: { position: 'absolute', width: 34, height: 34, borderColor: W },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  laser: { position: 'absolute', left: 14, right: 14, top: '50%', height: 2, backgroundColor: E.red },
  msg: { marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.7)' },
  msgT: { fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: '#fff', textAlign: 'center' },
  codeRow: { flexDirection: 'row', gap: 8, marginHorizontal: 16, marginBottom: 10 },
  codeIn: { flex: 1, minWidth: 0, height: 48, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 14, fontFamily: F.semi, fontSize: 16, color: '#fff', outlineWidth: 0 } as any,
  codeGo: { height: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  codeGoT: { fontFamily: F.bold, fontSize: 15, color: '#000' },
  panel: { backgroundColor: 'rgba(0,0,0,0.55)', paddingTop: 14, paddingBottom: 10, gap: 18 },
  modes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  mode: { flex: 1, height: 52, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', gap: 3 },
  modeOn: { backgroundColor: '#fff' },
  modeT: { fontFamily: F.semi, fontSize: 12, color: '#fff' },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32 },
  side: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  shutterWrap: { width: 84, height: 84, borderRadius: 42, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  hint: { fontFamily: F.semi, fontSize: 11, color: '#fff', textAlign: 'center' },
  consentWrap: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 } as any,
  consent: { padding: 18, borderRadius: 20, backgroundColor: '#0e1015', borderWidth: 1, borderColor: '#191c24', gap: 12 },
  consentT: { fontFamily: F.xbold, fontSize: 17, color: E.ink },
  consentB: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: E.ink },
  consentBtn: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: E.ink, justifyContent: 'center' },
  consentBtnT: { fontFamily: F.bold, fontSize: 15, color: '#000' },
  link: { fontFamily: F.semi, fontSize: 14, color: E.ink, textDecorationLine: 'underline' },
});
