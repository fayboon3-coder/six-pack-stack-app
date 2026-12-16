import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { E, F } from '../src/lib/theme';
import { addFood, recentFoods, SLOTS, SLOT_NAME, sized, slotNow, type MealSlot, type Recent } from '../src/lib/food';
import { searchCommon, searchPackaged, suggestions, type FoodHit } from '../src/lib/foodSearch';
import { logDescribed } from '../src/lib/foodJobs';
import { isoDate } from '../src/lib/logs';
import { AI_CONSENT_KEY, AI_CONSENT_TEXT } from '../src/lib/askboon';
import { PRIVACY_URL } from '../src/lib/access';
import { track } from '../src/lib/track';
import { picFor } from '../src/lib/foodMatch';
import { FoodThumb } from '../src/components/FoodTiles';
import FoodSheet, { type SheetFood } from '../src/components/FoodSheet';
import { goBack } from '../src/lib/nav';

type Mode = 'search' | 'describe' | 'voice' | 'custom';
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Log food without the camera: search, describe it in words, say it, or enter your own numbers. */
export default function AddFood() {
  const router = useRouter();
  const p = useLocalSearchParams<{ meal?: string; d?: string; mode?: string }>();
  const day = p.d || isoDate();
  const [meal, setMeal] = useState<MealSlot>((SLOTS as string[]).includes(String(p.meal)) ? (p.meal as MealSlot) : slotNow());
  const [mode, setMode] = useState<Mode>((['describe', 'voice', 'custom'] as string[]).includes(String(p.mode)) ? (p.mode as Mode) : 'search');
  const [picker, setPicker] = useState(false);
  const [q, setQ] = useState('');
  const [packaged, setPackaged] = useState<FoodHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [sheet, setSheet] = useState<SheetFood | null>(null);
  const [toast, setToast] = useState('');
  const [text, setText] = useState('');
  const [consent, setConsent] = useState<boolean | null>(null);
  const [askConsent, setAskConsent] = useState(false);
  const [c, setC] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });
  const toastT = useRef<any>(null);

  useEffect(() => { recentFoods(12, 30).then(setRecent); }, []);
  useEffect(() => { AsyncStorage.getItem(AI_CONSENT_KEY).then((v) => setConsent(v === 'yes' || process.env.EXPO_PUBLIC_DEMO === '1')).catch(() => setConsent(false)); }, []);

  // Common foods answer instantly; brands and packaged foods load a beat later.
  const common = useMemo(() => (q.trim().length >= 2 ? searchCommon(q, 12) : []), [q]);
  useEffect(() => {
    if (q.trim().length < 3) { setPackaged([]); setLoading(false); return; }
    const ctl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      const r = await searchPackaged(q, ctl.signal);
      if (!ctl.signal.aborted) { setPackaged(r); setLoading(false); }
    }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);
  const recentHits: FoodHit[] = useMemo(() => {
    const list = recent.map((r) => ({ key: 'r:' + r.name, name: r.name, brand: r.brand, serving: r.serving || '1 serving', per: r.per || { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat }, img: r.img, from: 'recent' as const }));
    const s = q.trim().toLowerCase();
    return s ? list.filter((h) => h.name.toLowerCase().includes(s)) : list;
  }, [recent, q]);
  const sugg = useMemo(() => suggestions(40), []);

  const toDay = () => router.dismissTo({ pathname: '/log-food', params: { d: day } });
  const flash = (m: string) => { setToast(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 1800); };

  const log = async (h: SheetFood, qty: number, slot: MealSlot) => {
    const n = sized(h.per, qty);
    await addFood({ name: h.name, brand: h.brand ?? null, ...n, img: h.img ?? null, serving: h.serving ?? null, qty, per: h.per, source: 'search', meal: slot }, day);
    track('food_logged', { source: 'search' });
    flash(`Added to ${SLOT_NAME[slot]}`);
  };

  const describe = async () => {
    if (!text.trim()) return;
    if (!consent) { setAskConsent(true); return; }
    await logDescribed(text, meal, day);
    track('food_describe', { voice: mode === 'voice' });
    toDay();
  };
  const agree = async () => {
    setConsent(true); setAskConsent(false); track('ai_consent', { where: 'describe' });
    try { await AsyncStorage.setItem(AI_CONSENT_KEY, 'yes'); } catch {}
    await logDescribed(text, meal, day);
    toDay();
  };

  const custom = async () => {
    const k = Number(c.kcal) || 0, pr = Number(c.protein) || 0;
    if (!k && !pr) return;
    await addFood({ name: c.name.trim() || 'Custom food', kcal: k, protein: pr, carbs: c.carbs ? Number(c.carbs) : null, fat: c.fat ? Number(c.fat) : null,
      serving: '1 serving', qty: 1, per: { kcal: k, protein: pr, carbs: c.carbs ? Number(c.carbs) : null, fat: c.fat ? Number(c.fat) : null }, source: 'custom', meal }, day);
    track('food_logged', { source: 'custom' });
    toDay();
  };

  const Row = ({ h }: { h: FoodHit }) => {
    const pic = h.img ? null : picFor(h.name);
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${h.name}, ${fmt(h.per.kcal)} calories`} onPress={() => setSheet({ name: h.name, brand: h.brand, serving: h.serving, per: h.per, img: h.img })} style={st.row}>
        {h.img ? <FoodThumb uri={h.img} size={44} /> : <FoodThumb {...pic!} size={44} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.rowT} numberOfLines={1}>{h.name}</Text>
          <Text style={st.rowS} numberOfLines={1}>{[`${fmt(h.per.kcal)} cal`, h.brand, h.serving].filter(Boolean).join(' · ')}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Add ${h.name}`} hitSlop={8} onPress={() => log({ name: h.name, brand: h.brand, serving: h.serving, per: h.per, img: h.img }, 1, meal)} style={st.plus}>
          <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke={E.ink} strokeWidth={3} strokeLinecap="round" /></Svg>
        </Pressable>
      </Pressable>
    );
  };

  const writing = mode === 'describe' || mode === 'voice';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: E.surface }} edges={['top', 'bottom']}>
      <View style={st.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => (mode !== 'search' && !p.mode ? setMode('search') : goBack(router, '/log-food'))} style={st.back}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={E.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Logging to ${SLOT_NAME[meal]}. Change meal`} onPress={() => setPicker(!picker)} style={st.title}>
          <Text style={st.titleT}>Log {SLOT_NAME[meal]}</Text>
          <Svg width={12} height={12} viewBox="0 0 24 24"><Path d="M6 9l6 6 6-6" stroke={E.ink} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>
        <View style={{ width: 36 }} />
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

      {mode === 'search' && (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, gap: 18 }}>
          <View style={st.tiles}>
            <Tile label="Custom Food" onPress={() => setMode('custom')} icon={<Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0" stroke={E.ink} strokeWidth={2} strokeLinecap="round" /><Circle cx={16} cy={7} r={2} stroke={E.ink} strokeWidth={2} fill="none" /><Circle cx={10} cy={12} r={2} stroke={E.ink} strokeWidth={2} fill="none" /><Circle cx={18} cy={17} r={2} stroke={E.ink} strokeWidth={2} fill="none" /></Svg>} />
            <Tile label="Describe Food" onPress={() => setMode('describe')} icon={<Svg width={24} height={24} viewBox="0 0 24 24"><Rect x={4} y={3} width={14} height={18} rx={2} stroke={E.ink} strokeWidth={2} fill="none" /><Path d="M8 8h6M8 12h6M8 16h3" stroke={E.ink} strokeWidth={2} strokeLinecap="round" /><Path d="M20 9l-5 9-2 1 .4-2.2 5-9z" stroke={E.ink} strokeWidth={1.8} fill={E.surface} strokeLinejoin="round" /></Svg>} />
            <Tile label="Voice Input" onPress={() => setMode('voice')} icon={<Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" stroke={E.ink} strokeWidth={2.2} strokeLinecap="round" /></Svg>} />
          </View>
          <View style={st.search}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Circle cx={11} cy={11} r={7} stroke={E.ink} strokeWidth={2.2} fill="none" /><Path d="M20 20l-4-4" stroke={E.ink} strokeWidth={2.2} strokeLinecap="round" /></Svg>
            <TextInput value={q} onChangeText={setQ} placeholder="Search foods or brands" placeholderTextColor={E.faint} style={st.searchIn}
              autoCorrect={false} returnKeyType="search" accessibilityLabel="Search foods" clearButtonMode="while-editing" />
            {loading && <ActivityIndicator size="small" color={E.faint} />}
          </View>

          {!!recentHits.length && (
            <View>
              <Text style={st.h}>{q.trim() ? 'From your log' : 'Recent'}</Text>
              {recentHits.slice(0, q.trim() ? 5 : 8).map((h) => <Row key={h.key} h={h} />)}
            </View>
          )}
          {q.trim().length >= 2 ? (
            <>
              {!!common.length && <View><Text style={st.h}>Foods</Text>{common.map((h) => <Row key={h.key} h={h} />)}</View>}
              {!!packaged.length && <View><Text style={st.h}>Brands and packaged</Text>{packaged.map((h) => <Row key={h.key} h={h} />)}</View>}
              {!common.length && !packaged.length && !loading && (
                <View style={st.empty}>
                  <Text style={st.emptyT}>No match for "{q.trim()}"</Text>
                  <Pressable accessibilityRole="button" onPress={() => { setText(q); setMode('describe'); }} style={st.emptyB}><Text style={st.emptyBT}>Describe it instead</Text></Pressable>
                </View>
              )}
            </>
          ) : (
            <View><Text style={st.h}>Suggestions</Text>{sugg.map((h) => <Row key={h.key} h={h} />)}</View>
          )}
        </ScrollView>
      )}

      {writing && (
        <View style={{ flex: 1, paddingHorizontal: 20, gap: 14 }}>
          <Text style={st.big}>{mode === 'voice' ? 'SAY WHAT YOU ATE' : 'DESCRIBE MEAL'}</Text>
          <Text style={st.ex}><Text style={st.exK}>Example:</Text> I had a steak rice bowl and 5 dumplings, plus a large Coke</Text>
          {mode === 'voice' && <Text style={st.hint}>Tap the microphone on your keyboard and say it like you'd tell a friend.</Text>}
          <TextInput value={text} onChangeText={setText} placeholder="Describe what you ate" placeholderTextColor={E.faint} autoFocus multiline
            style={st.desc} accessibilityLabel="Describe what you ate" />
          {askConsent && (
            <View style={st.consent}>
              <Text style={st.consentT}>Before Stack reads it</Text>
              <Text style={st.consentB}>{AI_CONSENT_TEXT}</Text>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Pressable accessibilityRole="button" onPress={agree} style={st.consentBtn}><Text style={st.consentBtnT}>OK, log it</Text></Pressable>
                <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={st.link}>Privacy</Text>
              </View>
            </View>
          )}
          <Pressable accessibilityRole="button" disabled={!text.trim()} onPress={describe} style={[st.go, !text.trim() && { opacity: 0.35 }]}>
            <Text style={st.goT}>+ Log</Text>
          </Pressable>
        </View>
      )}

      {mode === 'custom' && (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, gap: 12, paddingBottom: 40 }}>
          <Text style={st.big}>CUSTOM FOOD</Text>
          <Field label="Name" value={c.name} onChange={(v) => setC({ ...c, name: v })} placeholder="e.g. Mom's lasagna" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="Calories" value={c.kcal} onChange={(v) => setC({ ...c, kcal: v.replace(/\D/g, '') })} num />
            <Field label="Protein (g)" value={c.protein} onChange={(v) => setC({ ...c, protein: v.replace(/\D/g, '') })} num />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="Carbs (g)" value={c.carbs} onChange={(v) => setC({ ...c, carbs: v.replace(/\D/g, '') })} num />
            <Field label="Fat (g)" value={c.fat} onChange={(v) => setC({ ...c, fat: v.replace(/\D/g, '') })} num />
          </View>
          <Pressable accessibilityRole="button" disabled={!c.kcal && !c.protein} onPress={custom} style={[st.go, !c.kcal && !c.protein && { opacity: 0.35 }]}>
            <Text style={st.goT}>+ Log</Text>
          </Pressable>
        </ScrollView>
      )}

      <FoodSheet open={!!sheet} food={sheet} meal={meal} onClose={() => setSheet(null)}
        onSave={async (qty, slot, fixed) => { if (sheet) await log(fixed ? { ...sheet, per: fixed } : sheet, qty, slot); setSheet(null); }} />
      {!!toast && <View pointerEvents="none" style={st.toast}><Text style={st.toastT}>✓ {toast}</Text></View>}
    </SafeAreaView>
  );
}

const Tile = ({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={st.tile}>{icon}<Text style={st.tileT}>{label}</Text></Pressable>
);
const Field = ({ label, value, onChange, placeholder, num }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; num?: boolean }) => (
  <View style={{ flex: 1, gap: 6 }}>
    <Text style={st.fl}>{label}</Text>
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder || '0'} placeholderTextColor={E.faint} keyboardType={num ? 'number-pad' : 'default'} style={st.in} accessibilityLabel={label} />
  </View>
);

const st = StyleSheet.create({
  bar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  titleT: { fontFamily: F.bold, fontSize: 17, color: E.ink },
  menu: { marginHorizontal: 20, marginBottom: 8, borderRadius: 16, backgroundColor: E.paper, padding: 6 },
  menuI: { paddingVertical: 12, paddingHorizontal: 12 },
  menuT: { fontFamily: F.bold, fontSize: 16, color: E.ink },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 6 },
  tile: { flex: 1, height: 92, borderRadius: 18, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center', gap: 8 },
  tileT: { fontFamily: F.semi, fontSize: 13, color: E.ink, textAlign: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 50, borderBottomWidth: 1.5, borderBottomColor: E.ink },
  searchIn: { flex: 1, minWidth: 0, fontFamily: F.semi, fontSize: 16, color: E.ink, outlineWidth: 0 } as any,
  h: { fontFamily: F.xbold, fontSize: 20, letterSpacing: -0.4, color: E.ink, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: E.hair },
  rowT: { fontFamily: F.semi, fontSize: 15, color: E.ink },
  rowS: { fontFamily: F.medium, fontSize: 12.5, color: E.faint, marginTop: 2 },
  plus: { width: 34, height: 34, borderRadius: 17, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  empty: { padding: 16, borderRadius: 16, backgroundColor: E.paper, gap: 10, alignItems: 'flex-start' },
  emptyT: { fontFamily: F.semi, fontSize: 15, color: E.ink },
  emptyB: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: E.ink, justifyContent: 'center' },
  emptyBT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  big: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.6, color: E.ink, marginTop: 8 },
  ex: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: E.sub },
  exK: { fontFamily: F.bold, color: E.ink, backgroundColor: '#eef6c8' },
  hint: { fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: E.ink },
  desc: { minHeight: 90, maxHeight: 180, borderBottomWidth: 1.5, borderBottomColor: E.ink, fontFamily: F.semi, fontSize: 18, lineHeight: 25, color: E.ink, paddingVertical: 10, textAlignVertical: 'top', outlineWidth: 0 } as any,
  go: { height: 56, borderRadius: 14, backgroundColor: E.ink, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  goT: { fontFamily: F.bold, fontSize: 17, color: '#fff' },
  fl: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.1, color: E.faint, textTransform: 'uppercase' },
  in: { height: 50, borderRadius: 14, borderWidth: 1, borderColor: E.hair, backgroundColor: E.paper, paddingHorizontal: 14, fontFamily: F.semi, fontSize: 16, color: E.ink, outlineWidth: 0 } as any,
  consent: { padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: E.ink, gap: 10 },
  consentT: { fontFamily: F.xbold, fontSize: 15, color: E.ink },
  consentB: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: E.ink },
  consentBtn: { height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: E.ink, justifyContent: 'center' },
  consentBtnT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  link: { fontFamily: F.semi, fontSize: 14, color: E.ink, textDecorationLine: 'underline' },
  toast: { position: 'absolute', bottom: 40, alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 22, backgroundColor: E.ink },
  toastT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
});
