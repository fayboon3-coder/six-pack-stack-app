import { absDateOf } from '../../src/lib/quiz';
import { todayWhen } from '../../src/lib/life';
import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Polyline, Rect } from 'react-native-svg';
import { useAuth } from '../../src/lib/auth';
import { E, F } from '../../src/lib/theme';
import NoPlan from '../../src/components/NoPlan';
import { daysToSunday, phaseOf, PHOTO_WEEKS, todayIndex, weekOf } from '../../src/lib/program';
import { dayMeta } from '../../src/lib/workoutMeta';
import { heroPhoto } from '../../src/lib/heroPhotos';
import { HEADER_HD, hdUrl, workoutHD } from '../../src/lib/hd';
import { isoDate, lastSession, loggedDays } from '../../src/lib/logs';
import { isCoached, isFree, isLocked } from '../../src/lib/access';
import { addProtein, num, proteinGoal, readDay, stepGoal, syncPhoneSteps, type Day } from '../../src/lib/daily';
import { kcalToday, readFood, type FoodEntry } from '../../src/lib/food';
import { readMeals, writeMeals, type MealDay } from '../../src/lib/mealsToday';
import { mealTiles } from '../../src/lib/foodPhotos';
import { mealImage } from '../../src/lib/meals';
import { allWeighIns } from '../../src/lib/body';
import { goalDate, ratePerWeek, suggestFromLift, suggestNext, trendSeries, type SetRec, type TrendPoint } from '../../src/lib/trend';
import { adaptFor } from '../../src/lib/adaptive';
import { health } from '../../src/lib/health';
import { checkinState, focusOf, loadCoaching, type ClientCheckin, type Review } from '../../src/lib/coaching';
import { afterProtein } from '../../src/lib/reminders';
import { mondayOf } from '../../src/lib/recap';
import { track } from '../../src/lib/track';
import { showCoaching } from '../../src/components/Coach';
import BackOffice from '../../src/components/BackOffice';
import MealCard from '../../src/components/MealCard';
import Pic from '../../src/components/Pic';
import { CountUp, Drift, MotionScroll, Ping, Press, Reveal } from '../../src/components/motion';
import { DotTrack, GoalPath, MiniRing, WeekLine } from '../../src/components/charts';
import { FoodDay, ScanFab } from '../log-food';
import HomeWhoop from '../../src/components/HomeWhoop';
import { plain } from '../../src/lib/program';

const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
const BOON = require('../../assets/hero/boon_avatar.jpg');
const BOON_WIDE = require('../../assets/hero/boon_wide.jpg');
const SCALE = { uri: hdUrl(HEADER_HD.scale, 300) };
const LOGO = require('../../assets/logo-b.png');
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const EQUIP: Record<string, string> = { gym: 'Gym', db: 'Home', bw: 'No equipment' };
const LOWER = /squat|deadlift|rdl|leg_press|lunge|hip_thrust|split/;
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const dowOf = (t: string) => DOW.indexOf(t.trim().slice(0, 3).toLowerCase());
const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
const shortDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * Today: the home screen. One place for the whole day: the workout and its target, calories,
 * protein, steps and sleep, food logging, trend weight and the weekly calorie check, the Sunday
 * check-in, Boon (for 1:1 clients) and every tool in the app.
 */
export default function Today() {
  const { plan, profile, session, viewAs, isCoachAccount } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const uid = session?.user.id;
  const coached = isCoached(profile) && (!isCoachAccount || viewAs === 'coached');

  const [done, setDone] = useState<Set<string>>(new Set());
  const [day, setDay] = useState<Day>({ steps: 0, protein: 0, adds: [] });
  const [kcal, setKcal] = useState(0);
  const [food, setFood] = useState<FoodEntry[]>([]);
  const [meals, setMeals] = useState<MealDay>({ pick: {}, eaten: {} });
  const [series, setSeries] = useState<TrendPoint[]>([]);
  const [healthOn, setHealthOn] = useState(false);
  const [sleep, setSleep] = useState<number | null>(null);
  const [prev, setPrev] = useState<SetRec[] | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [checkins, setCheckins] = useState<ClientCheckin[]>([]);

  const t = plan ? todayIndex(plan) : null;
  const firstEx = plan && t ? plan.train.d[t.index]?.x[0]?.[0] : undefined;

  const load = useCallback(() => {
    if (!plan) return;
    readDay().then(setDay);
    kcalToday(plan).then(setKcal);
    readFood().then(setFood);
    readMeals().then(setMeals);
    allWeighIns(DEMO ? undefined : uid).then((w) => setSeries(trendSeries(w))).catch(() => {});
    health.isOn().then(async (on) => {
      setHealthOn(on);
      if (on) { const h = await health.today().catch(() => null); setSleep(h?.sleepMin ?? null); }
    }).catch(() => {});
    syncPhoneSteps().then((s) => { if (s != null) readDay().then(setDay); }).catch(() => {});
    if (DEMO) {
      if (process.env.EXPO_PUBLIC_DEMO_FRESH === '1') return; // design preview of a brand-new account
      const today = (new Date().getDay() + 6) % 7;
      setDone(new Set(plan.train.d.filter((d) => { const w = dowOf(d.t); return w >= 0 && (w + 6) % 7 < today; }).map((d) => d.t)));
      setPrev([{ weight: 135, reps: 10 }, { weight: 135, reps: 10 }, { weight: 135, reps: 10 }]);
    } else if (uid) {
      loggedDays(uid, isoDate(mondayOf())).then((r: any[]) => setDone(new Set(r.map((x) => x.day_label)))).catch(() => {});
      if (firstEx) lastSession(uid, [firstEx], isoDate()).then((p) => setPrev(p[firstEx] || [])).catch(() => setPrev([]));
    }
    if (coached && uid) loadCoaching(uid).then(({ reviews: r, checkins: c }) => { setReviews(r); setCheckins(c); }).catch(() => {});
  }, [plan, uid, coached, firstEx]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Boon's own account opens on the back office ("View the app as" switches to a client's Today).
  if (isCoachAccount && !viewAs) return <BackOffice />;
  if (!plan || !t) return <NoPlan name={profile?.first_name} />;

  /* ---------- the numbers ---------- */
  const name = (plan.name && plan.name !== 'You' ? plan.name : profile?.first_name) || '';
  const week = weekOf(plan.train.s);
  const phase = phaseOf(week);
  const days = plan.train.d;
  const meta = dayMeta(days[t.index], plan.train.c);
  const locked = isLocked(profile, week);
  const free = isFree(profile);
  const doneToday = t.isToday && done.has(days[t.index].t);
  const restDay = !t.isToday;
  // Their usual training time from Customize ("After work"), shown on today's workout.
  const when = todayWhen((profile?.quiz as any)?.life, t.isToday);
  const nextDow = dowOf(days[t.index].t);
  const equip = plan.train.cfg?.equip ? EQUIP[plan.train.cfg.equip] : undefined;
  const hero = heroPhoto(meta.muscles[0], plan.train.cfg?.equip);
  // No history yet: start from the weight they said they lift (advanced customization).
  const sug = firstEx && prev
    ? ((!prev.some((x) => x && x.reps != null) && suggestFromLift(days[t.index].x[0][1], plan?.train.cfg?.lifts?.[firstEx], LOWER.test(firstEx))) || suggestNext(days[t.index].x[0][1], prev, week, LOWER.test(firstEx)))
    : null;

  const kGoal = num(plan.kcal) || 2000, pGoal = proteinGoal(plan), sGoal = stepGoal(plan);
  const planned = days.length;
  const doneN = days.filter((d) => done.has(d.t)).length;

  const last = series.length ? series[series.length - 1] : null;
  const rate = ratePerWeek(series, 21);
  const goalW = Number((plan.goal_short || '').match(/(\d{2,3})\s*lbs/i)?.[1]) || Number((profile?.quiz as any)?.goal_weight) || null;
  const startW = Number(plain(plan.goal_long || '').match(/from\s*(\d{2,3})/i)?.[1]) || Number((profile?.quiz as any)?.weight) || series[0]?.w || null;
  const eta = last ? goalDate(last.t, rate, goalW) : null;
  const building = String((profile?.quiz as any)?.goal || '').startsWith('Build');
  const absDay = building ? '' : (eta ? shortDate(eta) : absDateOf(plan, (profile as any)?.quiz).replace(/^([A-Za-z]{3})[a-z]*/, '$1'));
  const weighedToday = series.some((p) => p.date === isoDate());
  const spark = series.slice(-30);
  const adapt = adaptFor(plan, profile, series);

  const toSun = daysToSunday();
  const photoWeek = PHOTO_WEEKS.includes(week);
  const cs = coached ? checkinState(reviews, checkins) : null;
  const focus = coached ? focusOf(reviews[0]) : null;
  const monday = new Date().getDay() === 1 || new Date().getDay() === 2;

  // Today's stack: workout (or rest), protein, steps.
  const stack = [
    { label: restDay ? 'Rest day' : 'Workout', ok: restDay || doneToday },
    { label: 'Protein', ok: day.protein >= pGoal },
    { label: 'Steps', ok: day.steps >= sGoal },
  ];
  const stackedN = stack.filter((s) => s.ok).length;
  const stackPct = [restDay || doneToday ? 1 : 0, day.protein / pGoal, day.steps / sGoal];

  // Next meal on the plan that isn't ticked off.
  const mealList = plan.meals || [];
  const mk = mealList.findIndex((_, k) => !meals.eaten[k]);
  const meal = mk >= 0 ? mealList[mk] : null;
  const opt = meal && meal.options.length ? meal.options[(meals.pick[mk] || 0) % meal.options.length] : null;
  // Today's meals as slices of the day's calories.
  const mealParts = mealList.map((m, k) => {
    const o = m.options.length ? m.options[(meals.pick[k] || 0) % m.options.length] : null;
    return { label: m.slot, kcal: o ? num(o.kcal) : 0, done: !!meals.eaten[k] };
  }).filter((p) => p.kcal > 0);
  const tickMeal = async () => {
    if (mk < 0 || !opt) return;
    const next = { ...meals, eaten: { ...meals.eaten, [mk]: true } };
    setMeals(next); await writeMeals(next);
    const g = num(opt.protein);
    if (g) { const d = await addProtein(g); setDay(d); afterProtein(d.protein, pGoal).catch(() => {}); }
    setKcal(await kcalToday(plan));
    track('meal_tick', { where: 'today' });
  };
  // After anything is logged from the box: the gauge, protein and stack move right away.
  const refreshFuel = async () => {
    if (!plan) return;
    const [k, d, f] = await Promise.all([kcalToday(plan), readDay(), readFood()]);
    setKcal(k); setDay(d); setFood(f);
    afterProtein(d.protein, pGoal).catch(() => {});
  };
  const quickProtein = async () => { const d = await addProtein(25); setDay(d); afterProtein(d.protein, pGoal).catch(() => {}); track('protein_add', { where: 'today', g: 25 }); };
  const openWorkout = () => (locked ? router.push('/unlock') : router.push({ pathname: '/day', params: { d: String(t.index) } }));
  const go = (path: string, ev?: string) => () => { if (ev) track('today_tap', { to: ev }); router.push(path as any); };

  const now = new Date();
  const dateLine = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();

  // The Whoop-style home (Dec 2026): Day Score from Fuel, Train and Move, the Abs Day, today's two jobs.
  const absDate = (() => {
    if (eta) return eta;
    const lab = absDateOf(plan, (profile as any)?.quiz);
    if (!lab) return null;
    const y = new Date().getFullYear(); let d = new Date(`${lab} ${y}`);
    if (isNaN(d.getTime())) return null;
    if (d.getTime() < Date.now() - 864e5) d = new Date(`${lab} ${y + 1}`);
    return d;
  })();
  const plannedAbs = (() => { const lab = absDateOf(plan, (profile as any)?.quiz); if (!lab) return null; const y = new Date().getFullYear(); let d = new Date(`${lab} ${y}`); if (isNaN(d.getTime())) return null; if (d.getTime() < Date.now() - 864e5) d = new Date(`${lab} ${y + 1}`); return d; })();
  const daysLeft = absDate ? Math.max(0, Math.ceil((absDate.getTime() - Date.now()) / 864e5)) : null;
  const onPace = eta && plannedAbs ? eta.getTime() <= plannedAbs.getTime() + 3 * 864e5 : null;
  const mealsDone = mealList.filter((_, k) => !!meals.eaten[k]).length;
  return (
    <HomeWhoop
      name={name} avatar={(name || 'Y').slice(0, 1).toUpperCase()}
      kcal={kcal} kGoal={kGoal} protein={day.protein} pGoal={pGoal} steps={day.steps} sGoal={sGoal}
      trained={restDay || doneToday} restDay={restDay}
      absDay={absDay} absLong={absDate ? absDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : ''} daysLeft={daysLeft} onPace={onPace}
      weight={last ? Math.round(last.w * 10) / 10 : null} building={building}
      workoutName={restDay ? `Up next: ${meta.type}` : meta.type}
      workoutSub={locked ? `Paused at week ${week}` : doneToday ? `Done · about ${meta.minutes} min` : `${meta.items.length} exercises · about ${meta.minutes} min${when ? ` · ${when}` : ''}`}
      workoutDone={doneToday} workoutLocked={locked}
      mealsDone={mealsDone} mealsTotal={mealList.length}
      coachNote={coached ? (focus ? `“${focus}”` : 'Your first note lands after your first Sunday check-in.') : null}
      free={free ? { week } : null}
      go={go} openWorkout={openWorkout}
    />
  );
}

/* ---------- pieces ---------- */

function Section({ label, right, onRight }: { label: string; right?: string; onRight?: () => void }) {
  return (
    <View style={[st.gutter, st.section]}>
      <Text style={st.sectionL} accessibilityRole="header">{label}</Text>
      {!!right && (onRight
        ? <Pressable accessibilityRole="button" onPress={onRight} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><Text style={st.sectionR}>{right}</Text><Arrow size={12} /></Pressable>
        : <Text style={[st.sectionR, { color: E.sub }]}>{right}</Text>)}
    </View>
  );
}

function Legend({ color, label, value, of, good, warn, action, onPress }: {
  color: string; label: string; value: string; of: string; good?: boolean; warn?: boolean;
  action?: { label: string; onPress: () => void }; onPress?: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${value} of ${of}`} onPress={onPress} style={st.leg}>
      <View style={[st.legBar, { backgroundColor: color }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.legK}>{label.toUpperCase()}</Text>
        <Text style={st.legV} numberOfLines={1}>
          <Text style={[st.legVb, good && { color: E.green }, warn && { color: E.red }]}>{value}</Text>
          <Text style={st.legOf}> / {of}</Text>
        </Text>
      </View>
      {!!action && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Add ${action.label} protein`} onPress={action.onPress} hitSlop={8} style={st.mAdd}>
          <Text style={st.mAddT}>{action.label}</Text>
        </Pressable>
      )}
      {good && !action && <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke={E.green} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>}
    </Pressable>
  );
}

function Action({ label, icon, extra, onPress }: { label: string; icon: React.ReactNode; extra?: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.action, pressed && { backgroundColor: '#faf9f6' }]}>
      <Svg width={24} height={24} viewBox="0 0 24 24">{icon}{extra}</Svg>
      <Text style={st.actionT}>{label}</Text>
    </Pressable>
  );
}

function Arrow({ color = E.ink, size = 14 }: { color?: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M9 5.5l6.5 6.5L9 18.5" stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

const st = StyleSheet.create({
  weekCard: { backgroundColor: E.surface, borderRadius: 22, borderWidth: 1, borderColor: E.hair, overflow: 'hidden' },
  gutter: { paddingHorizontal: 20 },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },

  mastRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 26, height: 26 },
  dateLine: { flex: 1, fontFamily: F.bold, fontSize: 11, letterSpacing: 1.6, color: E.sub },
  me: { width: 34, height: 34, borderRadius: 17, backgroundColor: E.ink, alignItems: 'center', justifyContent: 'center' },
  meT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  display: { fontFamily: F.black, fontSize: 40, lineHeight: 43, letterSpacing: -1.6, color: E.ink, marginTop: 22 },
  weekBar: { flexDirection: 'row', gap: 3, marginTop: 20 },
  seg: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#dcd9d1' },
  weekMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  weekT: { fontFamily: F.semi, fontSize: 12, color: E.sub },

  stack: { marginTop: 20, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: E.hair },
  stackK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: E.sub },
  stackRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  stackItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0 },
  tick: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#cfcbc2', alignItems: 'center', justifyContent: 'center' },
  stackT: { flexShrink: 1, fontFamily: F.semi, fontSize: 13, color: E.sub },

  note: { borderRadius: 22, backgroundColor: E.ink, padding: 18, gap: 14 },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  noteAv: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: E.red },
  noteK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: '#ff8a80' },
  noteS: { fontFamily: F.semi, fontSize: 14, color: '#fff', marginTop: 2 },
  noteQ: { fontFamily: F.xbold, fontSize: 21, lineHeight: 27, letterSpacing: -0.4, color: '#fff' },
  noteF: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.4, color: 'rgba(255,255,255,0.55)', marginTop: -6 },

  freeBand: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: E.hair, backgroundColor: E.surface },
  freeK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: E.red },
  freeT: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: E.ink, marginTop: 3 },
  freeBtn: { height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: E.red, alignItems: 'center', justifyContent: 'center' },
  freeBtnT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },

  section: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 34, marginBottom: 12 },
  sectionL: { fontFamily: F.xbold, fontSize: 22, letterSpacing: -0.6, color: E.ink },
  sectionR: { fontFamily: F.semi, fontSize: 14, color: E.ink },

  heroCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  heroImg: { height: 236, backgroundColor: E.ink, justifyContent: 'space-between' },
  heroTop: { padding: 16, flexDirection: 'row' },
  chip: { paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: 'rgba(16,23,42,0.72)', justifyContent: 'center' },
  chipT: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.3, color: '#fff' },
  heroBottom: { padding: 18, paddingTop: 0 },
  heroTitle: { fontFamily: F.black, fontSize: 32, lineHeight: 35, letterSpacing: -1, color: '#fff' },
  heroMeta: { fontFamily: F.semi, fontSize: 13.5, color: 'rgba(255,255,255,0.86)', marginTop: 6 },
  heroBody: { padding: 16, gap: 14 },
  targetRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  targetIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#eef1f8', alignItems: 'center', justifyContent: 'center' },
  targetK: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.4, color: E.red, marginBottom: 2 },
  target: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: E.ink },
  heroBtns: { flexDirection: 'row', gap: 10 },
  btnInk: { height: 52, borderRadius: 26, backgroundColor: E.ink, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnInkT: { fontFamily: F.bold, fontSize: 16, color: '#fff' },

  strip: { flexDirection: 'row', marginTop: 16 },
  stripCol: { flex: 1, alignItems: 'center', gap: 7 },
  stripL: { fontFamily: F.semi, fontSize: 11.5, color: E.faint },
  stripDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stripTrain: { backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  stripDone: { backgroundColor: E.ink, borderColor: E.ink },
  stripToday: { borderWidth: 2, borderColor: E.red },
  stripN: { fontFamily: F.bold, fontSize: 13, color: E.ink },
  restDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#cfcbc2' },
  stripCap: { fontFamily: F.medium, fontSize: 12.5, color: E.sub, textAlign: 'center', marginTop: 12 },

  grid: { borderRadius: 22, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  gridRow: { flexDirection: 'row' },
  vHair: { width: 1, backgroundColor: E.hair },
  hHair: { height: 1, backgroundColor: E.hair },
  metric: { flex: 1, padding: 16, minWidth: 0 },
  mK: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.4, color: E.sub },
  mHead: { flexDirection: 'row', alignItems: 'center', height: 26 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 4 },
  mV: { fontFamily: F.black, fontSize: 30, letterSpacing: -1.2, color: E.ink, fontVariant: ['tabular-nums'] },
  mU: { fontFamily: F.bold, fontSize: 15, color: E.ink },
  mOf: { fontFamily: F.medium, fontSize: 12.5, color: E.sub, marginTop: 1 },
  bar: { height: 3, borderRadius: 2, backgroundColor: E.soft, marginTop: 12, overflow: 'hidden' },
  barFill: { height: 3, borderRadius: 2, backgroundColor: E.ink },
  mFoot: { fontFamily: F.medium, fontSize: 12.5, color: E.sub, marginTop: 8 },
  mKr: { fontFamily: F.semi, fontSize: 12, color: E.sub },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 18, padding: 18 },
  ringV: { fontFamily: F.black, fontSize: 25, letterSpacing: -1, color: E.ink, fontVariant: ['tabular-nums'] },
  ringU: { fontFamily: F.bold, fontSize: 9, letterSpacing: 1.2, color: E.sub, marginTop: -1 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legBar: { width: 4, height: 30, borderRadius: 2 },
  legK: { fontFamily: F.bold, fontSize: 10, letterSpacing: 1.3, color: E.sub },
  legV: { marginTop: 1 },
  legVb: { fontFamily: F.black, fontSize: 19, letterSpacing: -0.6, color: E.ink, fontVariant: ['tabular-nums'] },
  legOf: { fontFamily: F.semi, fontSize: 12.5, color: E.sub },
  dayPlan: { paddingHorizontal: 18, paddingVertical: 14 },
  mini: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minWidth: 0 },
  miniV: { fontFamily: F.black, fontSize: 14, color: E.ink },
  miniO: { fontFamily: F.bold, fontSize: 10, color: E.sub },
  miniT: { fontFamily: F.semi, fontSize: 13, lineHeight: 17, color: E.ink, marginTop: 2 },
  heart: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#eef1f8', alignItems: 'center', justifyContent: 'center' },
  mAdd: { height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: E.ink, justifyContent: 'center' },
  mAddT: { fontFamily: F.bold, fontSize: 12, color: '#fff' },

  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, height: 92, borderRadius: 20, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair, alignItems: 'center', justifyContent: 'center', gap: 9 },
  actionT: { fontFamily: F.semi, fontSize: 13, color: E.ink },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 12, borderRadius: 20, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  mealMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  mealPic: { width: 64, height: 64, borderRadius: 14 },
  mealK: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.3, color: E.sub },
  mealT: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: E.ink, marginTop: 2 },
  mealS: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: E.sub, marginTop: 2 },
  eat: { height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: E.hair, flexDirection: 'row', alignItems: 'center', gap: 5 },
  eatT: { fontFamily: F.bold, fontSize: 13, color: E.ink },

  surface: { borderRadius: 22, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair, overflow: 'hidden' },
  bodyTop: { padding: 16, paddingBottom: 6 },
  big: { fontFamily: F.black, fontSize: 44, letterSpacing: -2, color: E.ink, fontVariant: ['tabular-nums'] },
  bigU: { fontFamily: F.bold, fontSize: 16, color: E.ink },
  bodyS: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: E.sub, marginTop: 2 },
  bodyGoal: { fontFamily: F.bold, fontSize: 13, lineHeight: 18, color: E.ink, marginTop: 2 },
  bodyRow: { flexDirection: 'row', gap: 10, padding: 12 },
  weighBtn: { flex: 1, height: 46, borderRadius: 23, backgroundColor: E.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  weighT: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  weighDone: { backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair },
  redDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#ff6b61' },
  ghostBtn: { height: 46, paddingHorizontal: 22, borderRadius: 23, borderWidth: 1, borderColor: E.hair, alignItems: 'center', justifyContent: 'center' },
  ghostT: { fontFamily: F.bold, fontSize: 15, color: E.ink },
  check: { marginHorizontal: 12, marginBottom: 12, padding: 14, borderRadius: 16, backgroundColor: E.paper },
  checkK: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.4, color: E.sub },
  checkT: { fontFamily: F.semi, fontSize: 14, lineHeight: 20, color: E.ink, marginTop: 4 },

  checkin: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingRight: 16 },
  checkinPic: { width: 76, height: 76, borderRadius: 16 },
  checkinPing: { position: 'absolute', top: 6, right: 6 },
  stripPing: { position: 'absolute', top: 18, right: 4, zIndex: 2 },
  typing: { flexDirection: 'row', gap: 4 },
  typeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: E.ink },

  ask: { height: 54, borderRadius: 27, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18 },
  askT: { flex: 1, fontFamily: F.medium, fontSize: 15, color: E.sub },
  prompt: { height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: E.soft, justifyContent: 'center' },
  promptT: { fontFamily: F.semi, fontSize: 13, color: E.ink },

  tool: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 },
  toolLine: { borderBottomWidth: 1, borderBottomColor: E.hair },
  toolIc: { width: 40, height: 40, borderRadius: 12, backgroundColor: E.paper, alignItems: 'center', justifyContent: 'center' },
  toolT: { fontFamily: F.bold, fontSize: 15.5, color: E.ink },
  toolS: { fontFamily: F.medium, fontSize: 13, color: E.sub, marginTop: 2 },
  hot: { paddingHorizontal: 6, height: 18, borderRadius: 5, backgroundColor: E.red, justifyContent: 'center' },
  hotT: { fontFamily: F.bold, fontSize: 9.5, letterSpacing: 0.8, color: '#fff' },

  coach: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#141c33', borderWidth: 1, borderColor: '#2a3456' },
  coachPic: { height: 210 },
  coachBody: { padding: 20, paddingTop: 4, gap: 8 },
  coachK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.4, color: '#ff8a80' },
  coachT: { fontFamily: F.black, fontSize: 28, lineHeight: 31, letterSpacing: -0.8, color: '#fff' },
  coachS: { fontFamily: F.medium, fontSize: 14.5, lineHeight: 21, color: 'rgba(255,255,255,0.88)' },
  coachBtn: { alignSelf: 'flex-start', height: 46, paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#d0362f', justifyContent: 'center', marginTop: 6 },
  coachBtnT: { fontFamily: F.black, fontSize: 15, color: '#fff' },

  colophon: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 2, color: E.faint, textAlign: 'center', marginTop: 40 },
});
