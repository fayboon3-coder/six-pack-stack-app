import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { F } from '../src/lib/theme';
/* The app's dark colorway (Dec 2026), same names as the light theme so every style keeps its role. */
const E = { paper: '#000000', surface: '#0e1015', ink: '#ffffff', sub: '#9aa0b2', faint: '#5d6377', hair: '#191c24', soft: '#1a1d24', red: '#ff5a4f', green: '#2fd17f', greenTint: '#123322' };
import { useAuth } from '../src/lib/auth';
import { readFood, removeFood, SLOTS, SLOT_NAME, sized, slotNow, slotOf, totals, updateFood, type FoodEntry, type MealSlot } from '../src/lib/food';
import { onFoodChange, retry, settleStale, startedAt } from '../src/lib/foodJobs';
import { num, proteinGoal, readDay } from '../src/lib/daily';
import { isoDate } from '../src/lib/logs';
import { readMeals } from '../src/lib/mealsToday';
import { picFor } from '../src/lib/foodMatch';
import { FoodThumb } from '../src/components/FoodTiles';
import FoodSheet from '../src/components/FoodSheet';
import { goBack } from '../src/lib/nav';
import { track } from '../src/lib/track';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
type PlanRow = { key: string; name: string; kcal: number; protein: number; slot: MealSlot };

const slotFromPlan = (s: string): MealSlot => (/break/i.test(s) ? 'breakfast' : /lunch/i.test(s) ? 'lunch' : /dinner|supper/i.test(s) ? 'dinner' : 'snack');
const dateOf = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };

/**
 * Food: one screen for the day. Calories left, macros, and every meal with what's in it.
 * Tap "+ Scan" to snap, scan a barcode or a label; "+ Log" on a meal to search, describe or add your own.
 */
export default function Food() { return <FoodDay />; }

/** The floating "+ Scan" button, for screens that sit above the tab bar (Today). */
export function ScanFab() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[st.fabWrap, { bottom: 66 + Math.max(insets.bottom, 12) + 16 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Scan food" onPress={() => { track('scan_open', { where: 'today' }); router.push({ pathname: '/scan', params: { meal: slotNow() } }); }} style={st.fab}>
        <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth={3} strokeLinecap="round" /></Svg>
        <Text style={st.fabT}>Scan</Text>
      </Pressable>
    </View>
  );
}

/** The Food screen. As a tab it has no back arrow and its Scan button sits above the tab bar. */
export function FoodDay({ tab = false, embed = false }: { tab?: boolean; embed?: boolean }) {
  const { plan } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const p = useLocalSearchParams<{ go?: string; d?: string }>();
  const today = isoDate();
  const [day, setDay] = useState(p.d || today);
  useEffect(() => { if (p.d) setDay(p.d); }, [p.d]);
  const [list, setList] = useState<FoodEntry[]>([]);
  const [planRows, setPlanRows] = useState<PlanRow[]>([]);
  const [edit, setEdit] = useState<FoodEntry | null>(null);
  const [logged, setLogged] = useState<Set<string>>(new Set());
  const [dayProtein, setDayProtein] = useState<number | null>(null);

  // Old links ("snap a meal", "scan a label") open the camera straight away.
  useEffect(() => {
    if (p.go === 'meal') router.replace({ pathname: '/scan', params: { mode: 'scan' } });
    else if (p.go === 'label') router.replace({ pathname: '/scan', params: { mode: 'label' } });
  }, [p.go]);

  const load = useCallback(async () => {
    const l = await readFood(day);
    if (await settleStale(l, day)) setList(await readFood(day)); else setList(l);
    // Protein has one count for the day (logged foods, ticked plan meals and quick +25 g adds), shared with Today.
    setDayProtein((await readDay(day)).protein);
    if (plan?.meals?.length) {
      const m = await readMeals(day);
      setPlanRows(plan.meals.flatMap((meal, k) => {
        if (!m.eaten[k] || !meal.options.length) return [];
        const o = meal.options[(m.pick[k] || 0) % meal.options.length];
        return [{ key: 'plan' + k, name: o.name, kcal: num(o.kcal), protein: num(o.protein), slot: slotFromPlan(meal.slot) }];
      }));
    } else setPlanRows([]);
    // Dots on the week strip: days with anything logged.
    const d0 = dateOf(day); d0.setDate(d0.getDate() - d0.getDay());
    const s = new Set<string>();
    for (let i = 0; i < 7; i++) { const x = new Date(d0); x.setDate(d0.getDate() + i); const iso = isoDate(x); if ((await readFood(iso)).length) s.add(iso); }
    setLogged(s);
  }, [day, plan]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => onFoodChange(load), [load]);

  if (!plan) return null;
  const t = totals(list);
  const planK = planRows.reduce((n, r) => n + r.kcal, 0), planP = planRows.reduce((n, r) => n + r.protein, 0);
  const eaten = t.kcal + planK, protein = dayProtein ?? t.protein + planP;
  const kGoal = num(plan.kcal) || 2000, pGoal = proteinGoal(plan);
  const fGoal = num(plan.fat) || Math.round((kGoal * 0.27) / 9);
  const cGoal = num(plan.carbs) || Math.max(0, Math.round((kGoal - pGoal * 4 - fGoal * 9) / 4));
  const left = kGoal - eaten;

  const d0 = dateOf(day); d0.setDate(d0.getDate() - d0.getDay());
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(d0); x.setDate(d0.getDate() + i); return isoDate(x); });
  const shiftWeek = (n: number) => { const x = dateOf(day); x.setDate(x.getDate() + n * 7); const iso = isoDate(x); setDay(iso > today ? today : iso); };

  const scan = (meal?: MealSlot) => router.push({ pathname: '/scan', params: { meal: meal || (day === today ? slotNow() : 'lunch'), d: day } });
  const add = (meal: MealSlot) => router.push({ pathname: '/add-food', params: { meal, d: day } });

  const body = (
      <>
        {/* Week strip */}
        <View style={st.card}>
          <View style={st.week}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous week" hitSlop={8} onPress={() => shiftWeek(-1)} style={st.arrow}>
              <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={E.faint} strokeWidth={3} fill="none" strokeLinecap="round" /></Svg>
            </Pressable>
            {week.map((iso, i) => {
              const on = iso === day, future = iso > today;
              return (
                <Pressable key={iso} accessibilityRole="button" accessibilityState={{ selected: on, disabled: future }} disabled={future} onPress={() => setDay(iso)} style={st.dayCol}>
                  <Text style={[st.dow, future && { opacity: 0.35 }]}>{DOW[i]}</Text>
                  <View style={[st.dayNum, on && st.dayOn, iso === today && !on && st.dayToday]}>
                    <Text style={[st.dayNumT, on && { color: '#000' }, future && { opacity: 0.35 }]}>{Number(iso.slice(8))}</Text>
                  </View>
                  <View style={[st.dot, { opacity: logged.has(iso) ? 1 : 0 }]} />
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityLabel="Next week" hitSlop={8} disabled={week[6] >= today} onPress={() => shiftWeek(1)} style={[st.arrow, week[6] >= today && { opacity: 0.2 }]}>
              <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={E.faint} strokeWidth={3} fill="none" strokeLinecap="round" /></Svg>
            </Pressable>
          </View>
        </View>

        {/* Calories */}
        <View style={[st.card, st.calCard]}>
          <View style={st.calHead}>
            <Text style={st.cardT}>Calories</Text>
            <Text style={st.formula}>Goal − Food = Left</Text>
          </View>
          <View style={st.ringWrap}>
            <Ring pct={eaten / kGoal} over={left < 0}>
              <Text style={[st.ringN, left < 0 && { color: E.red }]}>{fmt(Math.abs(left))}</Text>
              <Text style={st.ringL}>{left < 0 ? 'calories over' : 'calories left'}</Text>
            </Ring>
          </View>
          <View style={st.calRow}>
            <Stat v={fmt(eaten)} l="Food" />
            <View style={st.vRule} />
            <Stat v={fmt(kGoal)} l="Goal" />
          </View>
          <View style={st.hRule} />
          <View style={st.grid}>
            <Macro label="Protein" v={protein} goal={pGoal} unit="g" color={E.red} big />
            <Macro label="Carbs" v={t.carbs} goal={cGoal} unit="g" color="#d79a2b" big />
            <Macro label="Fat" v={t.fat} goal={fGoal} unit="g" color="#6b7ae0" big />
          </View>
          <View style={[st.grid, { marginTop: 22 }]}>
            <Macro label="Fiber" v={t.fiber} goal={30} unit="g" color="#3f9b6c" />
            <Macro label="Sugar" v={t.sugar} goal={50} unit="g" color="#c46aa0" limit />
            <Macro label="Sodium" v={t.sodium} goal={2300} unit="mg" color="#5d8fb8" limit />
          </View>
        </View>

        {/* Meals */}
        {SLOTS.map((slot) => {
          const items = list.filter((f) => slotOf(f) === slot);
          const fromPlan = planRows.filter((r) => r.slot === slot);
          const kc = totals(items).kcal + fromPlan.reduce((n, r) => n + r.kcal, 0);
          return (
            <View key={slot} style={st.card}>
              <View style={st.mealHead}>
                <View>
                  <Text style={st.cardT}>{SLOT_NAME[slot]}</Text>
                  {kc > 0 && <Text style={st.mealK}>{fmt(kc)} cal</Text>}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Log ${SLOT_NAME[slot]}`} onPress={() => add(slot)} style={st.logB}>
                  <Text style={st.logBT}>+ Log</Text>
                </Pressable>
              </View>
              {(items.length > 0 || fromPlan.length > 0) && <View style={st.rule} />}
              {fromPlan.map((r) => (
                <Pressable key={r.key} accessibilityRole="button" onPress={() => router.push('/plan')} style={st.row}>
                  <FoodThumb {...picFor(r.name)} size={48} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.rowT} numberOfLines={1}>{r.name}</Text>
                    <Text style={st.rowS}>{fmt(r.kcal)} cal · {fmt(r.protein)} g protein · from your plan</Text>
                  </View>
                </Pressable>
              ))}
              {items.map((f) => <Entry key={f.id} f={f} onPress={() => setEdit(f)} />)}
            </View>
          );
        })}
      </>
  );
  const scanPill = (
    <View pointerEvents="box-none" style={[st.fabWrap, tab && { bottom: 66 + Math.max(insets.bottom, 12) + 16 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Scan food" onPress={() => { track('scan_open', { where: 'food' }); scan(); }} style={st.fab}>
          <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth={3} strokeLinecap="round" /></Svg>
          <Text style={st.fabT}>Scan</Text>
        </Pressable>
      </View>

  );
  const sheet = (
      <FoodSheet open={!!edit} mode="edit" meal={edit ? slotOf(edit) : 'lunch'}
        food={edit ? { name: edit.name, brand: edit.brand, serving: edit.serving, img: edit.img, note: edit.note, qty: edit.qty || 1,
          per: edit.per || { kcal: edit.kcal, protein: edit.protein, carbs: edit.carbs, fat: edit.fat, fiber: edit.fiber, sugar: edit.sugar, sodium: edit.sodium } } : null}
        failed={edit?.failed}
        onClose={() => setEdit(null)}
        onRetry={edit ? async () => { const e = edit; setEdit(null); await retry(e, day); load(); } : undefined}
        onDelete={edit ? async () => { await removeFood(edit.id, day); setEdit(null); load(); } : undefined}
        onSave={async (qty, meal, fixed) => {
          if (!edit) return;
          const per = fixed || edit.per || { kcal: edit.kcal / (edit.qty || 1), protein: edit.protein / (edit.qty || 1), carbs: edit.carbs != null ? edit.carbs / (edit.qty || 1) : null, fat: edit.fat != null ? edit.fat / (edit.qty || 1) : null };
          await updateFood(edit.id, { ...sized(per, qty), qty, per, meal }, day);
          setEdit(null); load();
        }} />
  );

  // On Today the food day sits inside Today's own scroll, with the Scan button floating above the tab bar.
  if (embed) return <View style={{ gap: 16 }}>{body}{sheet}</View>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: E.paper }} edges={['top']}>
      <View style={st.bar}>
        {tab ? <View style={{ width: 36 }} /> : (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => goBack(router, '/')} style={st.back}>
            <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={E.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        )}
        <Text style={st.h1}>Food</Text>
        {day !== today ? (
          <Pressable accessibilityRole="button" onPress={() => setDay(today)} style={st.todayB}><Text style={st.todayT}>Today</Text></Pressable>
        ) : <View style={{ width: 60 }} />}
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tab ? 210 : 130, gap: 16 }}>
        {body}
      </ScrollView>

      {scanPill}
      {sheet}
    </SafeAreaView>
  );
}

/** One logged food. Still being read: "Analyzing food…" with a progress bar. */
function Entry({ f, onPress }: { f: FoodEntry; onPress: () => void }) {
  const pic = f.img ? null : picFor(f.name);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={f.pending ? 'Analyzing food' : `${f.name}, ${f.kcal} calories`} onPress={onPress} style={st.row}>
      <View>
        {f.img ? <Image source={{ uri: f.img }} style={st.thumb} /> : <FoodThumb {...pic!} size={48} />}
        {f.pending && <View style={st.thumbDim}><Pct id={f.id} at={f.at} small /></View>}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {f.pending ? (
          <>
            <Text style={st.rowT} numberOfLines={1}>{f.source === 'describe' ? f.name : f.source === 'label' ? 'Reading label…' : 'Analyzing food…'}</Text>
            <Progress id={f.id} at={f.at} />
          </>
        ) : f.failed ? (
          <>
            <Text style={st.rowT} numberOfLines={1}>{f.source === 'describe' ? f.name : 'Couldn\'t read that one'}</Text>
            <Text style={[st.rowS, { color: E.red }]}>Tap to try again</Text>
          </>
        ) : (
          <>
            <Text style={st.rowT} numberOfLines={1}>{f.name}</Text>
            <Text style={st.rowS} numberOfLines={1}>{fmt(f.kcal)} cal · {fmt(f.protein)} g protein{f.qty && f.qty !== 1 ? ` · ${f.qty} servings` : ''}</Text>
          </>
        )}
      </View>
      {!f.pending && !f.failed && <Text style={st.time}>{new Date(f.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</Text>}
    </Pressable>
  );
}

/** How far along a read is: eases toward 95% over about 12 seconds, then waits for the answer. */
function useProgress(id: string, at = Date.now()) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      const s = startedAt(id) || at;
      const e = (Date.now() - s) / 1000;
      setPct(Math.min(95, Math.round(95 * (1 - Math.exp(-e / 5)))));
    }, 250);
    return () => clearInterval(t);
  }, [id]);
  return pct;
}
function Pct({ id, at, small }: { id: string; at?: number; small?: boolean }) {
  const pct = useProgress(id, at);
  return <Text style={[st.pct, small && { fontSize: 12 }]}>{pct}%</Text>;
}
function Progress({ id, at }: { id: string; at?: number }) {
  const pct = useProgress(id, at);
  return <View style={st.prog}><View style={[st.progIn, { width: `${pct}%` }]} /></View>;
}

function Ring({ pct, over, children }: { pct: number; over?: boolean; children: React.ReactNode }) {
  const size = 184, sw = 12, r = (size - sw) / 2, c = 2 * Math.PI * r;
  const a = useRef(new Animated.Value(0)).current;
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = a.addListener(({ value }) => setV(value));
    Animated.timing(a, { toValue: Math.max(0, Math.min(1, pct)), duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => a.removeListener(id);
  }, [pct]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={E.soft} strokeWidth={sw} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={over ? E.red : E.ink} strokeWidth={sw} fill="none" strokeLinecap="round"
          strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - v)} />
      </Svg>
      {children}
    </View>
  );
}
const Stat = ({ v, l }: { v: string; l: string }) => (
  <View style={{ alignItems: 'center', width: 80 }}><Text style={st.statV}>{v}</Text><Text style={st.statL}>{l}</Text></View>
);
function Macro({ label, v, goal, unit, color, limit, big }: { label: string; v: number; goal: number; unit: string; color: string; limit?: boolean; big?: boolean }) {
  const over = limit && v > goal;
  return (
    <View style={st.macro}>
      <View style={st.macroLab}><View style={[st.mDot, { backgroundColor: color }]} /><Text style={st.macroL}>{label}</Text></View>
      <Text style={[big ? st.macroVBig : st.macroV, over && { color: E.red }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(v)}</Text>
      <Text style={st.macroG} numberOfLines={1}>of {fmt(goal)} {unit}</Text>
      <View style={[st.track, { backgroundColor: color + '59' }]}><View style={[st.barIn, { width: `${Math.min(100, (v / Math.max(1, goal)) * 100)}%`, backgroundColor: over ? E.red : color }]} /></View>
    </View>
  );
}

const st = StyleSheet.create({
  bar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  h1: { fontFamily: F.black, fontSize: 22, letterSpacing: -0.6, color: E.ink },
  todayB: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#ffffff', justifyContent: 'center' },
  todayT: { fontFamily: F.bold, fontSize: 13, color: '#000' },
  card: { backgroundColor: E.surface, borderRadius: 24, borderWidth: 1, borderColor: E.hair, paddingVertical: 18, paddingHorizontal: 20 },
  calCard: { paddingTop: 22, paddingBottom: 24 },
  ringWrap: { alignItems: 'center', marginTop: 22, marginBottom: 18 },
  vRule: { width: 1, height: 36, backgroundColor: E.hair },
  hRule: { height: 1, backgroundColor: E.hair, marginTop: 22, marginBottom: 20 },
  cardT: { fontFamily: F.xbold, fontSize: 19, letterSpacing: -0.4, color: E.ink },
  week: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 18, alignItems: 'center' },
  dayCol: { flex: 1, alignItems: 'center', gap: 8 },
  dow: { fontFamily: F.semi, fontSize: 12, color: E.faint },
  dayNum: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: E.ink },
  dayToday: { borderWidth: 1.5, borderColor: E.ink },
  dayNumT: { fontFamily: F.bold, fontSize: 15, color: E.ink, fontVariant: ['tabular-nums'] },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: E.red },
  calHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goal: { fontFamily: F.semi, fontSize: 14, color: E.ink },
  formula: { fontFamily: F.medium, fontSize: 12.5, color: E.faint },
  calRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  ringN: { fontFamily: F.black, fontSize: 40, letterSpacing: -1.4, color: E.ink, fontVariant: ['tabular-nums'] },
  ringL: { fontFamily: F.semi, fontSize: 13, color: E.sub, marginTop: 2 },
  statV: { fontFamily: F.xbold, fontSize: 22, color: E.ink, fontVariant: ['tabular-nums'], textAlign: 'center' },
  statL: { fontFamily: F.semi, fontSize: 12.5, color: E.sub, marginTop: 4, textAlign: 'center' },
  grid: { flexDirection: 'row', columnGap: 18 },
  macro: { flex: 1, minWidth: 0 },
  macroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  macroLab: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mDot: { width: 8, height: 8, borderRadius: 4 },
  macroL: { fontFamily: F.semi, fontSize: 12.5, color: E.sub },
  macroV: { fontFamily: F.xbold, fontSize: 17, color: E.ink, fontVariant: ['tabular-nums'], marginTop: 4 },
  macroVBig: { fontFamily: F.black, fontSize: 24, letterSpacing: -0.6, color: E.ink, fontVariant: ['tabular-nums'], marginTop: 4 },
  macroG: { fontFamily: F.medium, fontSize: 11.5, color: E.faint, marginTop: 1, marginBottom: 8 },
  track: { height: 5, borderRadius: 3, backgroundColor: E.soft, overflow: 'hidden' },
  barIn: { height: 5, borderRadius: 3 },
  mealHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mealK: { fontFamily: F.semi, fontSize: 12.5, color: E.sub, marginTop: 2 },
  logB: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: E.paper, justifyContent: 'center' },
  logBT: { fontFamily: F.bold, fontSize: 14, color: E.ink },
  rule: { height: 1, backgroundColor: E.hair, marginTop: 14, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  thumb: { width: 48, height: 48, borderRadius: 12, backgroundColor: E.soft },
  thumbDim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12, backgroundColor: 'rgba(16,23,42,0.55)', alignItems: 'center', justifyContent: 'center' },
  pct: { fontFamily: F.bold, fontSize: 13, color: '#fff' },
  rowT: { fontFamily: F.semi, fontSize: 15, color: E.ink },
  rowS: { fontFamily: F.medium, fontSize: 12.5, color: E.faint, marginTop: 3 },
  time: { fontFamily: F.medium, fontSize: 11.5, color: E.faint },
  prog: { height: 4, borderRadius: 2, backgroundColor: E.soft, marginTop: 8, overflow: 'hidden' },
  progIn: { height: 4, borderRadius: 2, backgroundColor: E.ink },
  fabWrap: { position: 'absolute', left: 0, right: 0, bottom: 34, alignItems: 'center' },
  fab: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 56, paddingHorizontal: 28, borderRadius: 28, backgroundColor: E.red, shadowColor: '#ff5a4f', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  fabT: { fontFamily: F.bold, fontSize: 17, color: '#fff' },
});
