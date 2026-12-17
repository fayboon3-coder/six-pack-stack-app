import { absDateOf } from '../../src/lib/quiz';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { D } from '../../src/components/HomeWhoop';
import { MotionScroll } from '../../src/components/motion';
import { useAuth } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { C, F } from '../../src/lib/theme';
import Page from '../../src/components/Page';
import PageTitle from '../../src/components/PageTitle';
import Panel from '../../src/components/Panel';
import NoPlan from '../../src/components/NoPlan';
import TrendChart from '../../src/components/TrendChart';
import { plain, weekOf } from '../../src/lib/program';
import { exName } from '../../src/lib/workoutMeta';
import type { Checkin } from '../../src/lib/types';
import { CoachCard } from '../../src/components/Coach';
import { allWeighIns } from '../../src/lib/body';
import { e1rm, goalDate, ratePerWeek, trendSeries, weighInsThisWeek, type TrendPoint } from '../../src/lib/trend';
import { isoDate } from '../../src/lib/logs';
import { listPhotos, type ProgressPhoto } from '../../src/lib/photos';
import { adaptFor, applyAdapt } from '../../src/lib/adaptive';
import { demoHistory, mondayOf } from '../../src/lib/recap';
import { isCoached } from '../../src/lib/access';
import { track } from '../../src/lib/track';
import { DotTrack, DrawSpark, GoalPath, PhotoSlots, TrendExplainer, WeekBars } from '../../src/components/charts';
import { maintenance, strengthChange } from '../../src/lib/lifts';
import { readMeasures, type Measure } from '../../src/lib/liftStore';
import { readFood, totals } from '../../src/lib/food';

type Log = { exercise_id: string; weight: number | null; reps: number | null; logged_on: string };
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
const withTimeout = <T,>(p: PromiseLike<T>, ms: number, fallback: T) => Promise.race([Promise.resolve(p).catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
const RANGES = [['30D', 30], ['90D', 90], ['All', 999]] as const;
const short = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Progress: trend weight and goal date, weekly calorie check, photos, strength, recap. */
export default function Progress() {
  const { plan, profile, session, updatePlan } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Checkin[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [series, setSeries] = useState<TrendPoint[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [range, setRange] = useState<number>(90);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState(false);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [intake, setIntake] = useState<{ date: string; kcal: number }[]>([]);

  useFocusEffect(useCallback(() => {
    const uid = session?.user.id;
    allWeighIns(DEMO ? undefined : uid).then((w) => setSeries(trendSeries(w))).catch(() => {});
    readMeasures().then(setMeasures).catch(() => {});
    // Logged calories for the last 21 days (yesterday back), for real maintenance.
    (async () => {
      if (DEMO) { setIntake(Array.from({ length: 14 }, (_, k) => ({ date: String(k), kcal: 2250 + ((k * 37) % 120) }))); return; }
      const out: { date: string; kcal: number }[] = [];
      for (let k = 1; k <= 21; k++) { const d = new Date(); d.setDate(d.getDate() - k); const iso = isoDate(d); out.push({ date: iso, kcal: totals(await readFood(iso)).kcal }); }
      setIntake(out);
    })().catch(() => {});
    if (DEMO) { setLogs(process.env.EXPO_PUBLIC_DEMO_FRESH === '1' ? [] : demoHistory()); listPhotos('demo', plan?.train.s).then(setPhotos); return; }
    if (!uid) return;
    withTimeout(supabase.from('checkins').select('id,week,checkin_date,weight,workouts,nutrition_days,energy,win').eq('user_id', uid).order('checkin_date', { ascending: true }), 5000, { data: [] } as any)
      .then(({ data }: any) => setRows((data as Checkin[]) || []));
    withTimeout(supabase.from('workout_logs').select('exercise_id,weight,reps,logged_on').eq('user_id', uid).order('logged_on', { ascending: true }).limit(5000), 5000, { data: [] } as any)
      .then(({ data }: any) => setLogs((data as Log[]) || []));
    listPhotos(uid, plan?.train.s).then(setPhotos).catch(() => {});
  }, [session, plan?.train.s]));

  if (!plan) return <NoPlan name={profile?.first_name} />;
  const week = weekOf(plan.train.s);
  const coached = isCoached(profile);

  // ---- Trend weight + goal date
  const goalW = Number((plan.goal_short || '').match(/(\d{2,3})\s*lbs/i)?.[1]) || Number((profile?.quiz as any)?.goal_weight) || null;
  const startW = Number(plain(plan.goal_long || '').match(/from\s*(\d{2,3})/i)?.[1]) || Number((profile?.quiz as any)?.weight) || series[0]?.w || null;
  const last = series.length ? series[series.length - 1] : null;
  const rate = ratePerWeek(series, 21);
  const eta = last ? goalDate(last.t, rate, goalW) : null;
  const building = String((profile?.quiz as any)?.goal || '').startsWith('Build');
  const absPlanned = building ? '' : absDateOf(plan, (profile as any)?.quiz);
  const shortD = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const since = last && startW ? Math.round((last.t - startW) * 10) / 10 : null;
  const pct = startW && goalW && last && startW !== goalW ? Math.max(0, Math.min(100, Math.round(((startW - last.t) / (startW - goalW)) * 100))) : 0;
  const todayW = series.find((p) => p.date === isoDate());
  const thisWeek = weighInsThisWeek(series, isoDate());
  const end12 = plan.train.s ? new Date(new Date(plan.train.s + 'T12:00:00').getTime() + 83 * 864e5) : null;
  const paceLine = rate == null
    ? thisWeek < 3 ? `Weigh in ${3 - thisWeek} more morning${3 - thisWeek === 1 ? '' : 's'} this week to see your pace.` : 'A few more weigh-ins and your pace shows up here.'
    : rate < -0.05 ? `Down ${Math.abs(rate).toFixed(1)} lbs a week` : rate > 0.05 ? `Up ${rate.toFixed(1)} lbs a week` : 'Holding steady this month';

  // ---- Weekly calorie check
  const adapt = adaptFor(plan, profile, series);
  const accept = async (to: number) => {
    if (!session || !profile) return;
    setBusy(true);
    const next = await applyAdapt(session.user.id, profile, plan, to);
    setBusy(false);
    if (next) { updatePlan(next); track('adaptive_accept', { to }); }
  };

  // ---- Strength: estimated max per lift, first week vs latest
  const byEx: Record<string, { d: string; e: number }[]> = {};
  for (const l of logs) {
    const w = Number(l.weight) || 0; if (!w) continue;
    const e = e1rm(w, Number(l.reps) || 1);
    const arr = (byEx[l.exercise_id] ||= []);
    const lastPt = arr[arr.length - 1];
    if (lastPt && lastPt.d === l.logged_on) lastPt.e = Math.max(lastPt.e, e); else arr.push({ d: l.logged_on, e });
  }
  const lifts = Object.entries(byEx).filter(([, v]) => v.length > 0).map(([id, v]) => ({ id, pts: v, first: v[0].e, last: v[v.length - 1].e, gain: v[v.length - 1].e - v[0].e }))
    .sort((a, b) => b.gain - a.gain || b.last - a.last).slice(0, 4);
  const strength = strengthChange(Object.fromEntries(Object.entries(byEx).map(([k, v]) => [k, v.map((p) => p.e)])));
  const maint = maintenance(intake, ratePerWeek(series, 21));
  const logDays = intake.filter((d) => d.kcal >= 800).length;
  const mFirst = measures[0], mLast = measures[measures.length - 1];
  const waistCh = mFirst?.waist != null && mLast?.waist != null && measures.length > 1 ? Math.round((mLast.waist - mFirst.waist) * 100) / 100 : null;
  const start = plan.train.s ? new Date(plan.train.s + 'T00:00:00').getTime() : 0;
  const vol: Record<number, number> = {};
  for (const l of logs) {
    const wk = start ? Math.min(12, Math.max(1, Math.floor((new Date(l.logged_on + 'T12:00:00').getTime() - start) / 864e5 / 7) + 1)) : 1;
    vol[wk] = (vol[wk] || 0) + (Number(l.weight) || 0) * (Number(l.reps) || 0);
  }

  // ---- Photos: first vs latest (front if they have it)
  const fronts = photos.filter((p) => p.angle === 'front');
  const pool = fronts.length >= 2 ? fronts : photos;
  const firstP = pool[0], lastP = pool.length > 1 ? pool[pool.length - 1] : null;
  const recapMonday = new Date().getDay() >= 1 && new Date().getDay() <= 2 ? (() => { const m = mondayOf(); m.setDate(m.getDate() - 7); return m; })() : mondayOf();

  // ---- Change over time (MacroFactor-style): trend now vs 7 / 30 days ago, and since the start
  const tAt = (daysAgo: number) => {
    if (!last) return null;
    const cut = new Date(last.date + 'T12:00:00').getTime() - daysAgo * 864e5;
    const before = series.filter((p) => new Date(p.date + 'T12:00:00').getTime() <= cut);
    return before.length ? before[before.length - 1].t : null;
  };
  const ch = (v: number | null) => (v == null || !last ? null : Math.round((last.t - v) * 10) / 10);
  const changes: [string, number | null][] = [['7 days', ch(tAt(7))], ['30 days', ch(tAt(30))], ['Total', series.length ? ch(series[0].t) : since]];
  const goodDir = (v: number) => (building ? v > 0 : v < 0);
  const etaLabel = eta ? shortD(eta) : absPlanned ? absPlanned.replace(/,?\s*\d{4}$/, '') : null;
  const onPace = !!eta;
  const R = 54, CIRC = 2 * Math.PI * R;
  const tabH = 66 + Math.max(insets.bottom, 12);

  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <View style={[st.top, { paddingTop: insets.top + 10 }]}>
        <Text style={st.title} accessibilityRole="header">Progress</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/weigh-in')} style={st.weighBtn} hitSlop={6}>
          <Svg width={15} height={15} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke="#000" strokeWidth={2.8} strokeLinecap="round" /></Svg>
          <Text style={st.weighBtnT}>Weigh in</Text>
        </Pressable>
      </View>
      <MotionScroll contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: tabH + 40, gap: 12 }} showsVerticalScrollIndicator={false}>

        {/* Abs Day: the goal, as a ring */}
        <Pressable accessibilityRole="button" onPress={() => router.push('/weigh-in')} style={st.hero}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.k}>{building ? 'GOAL DAY' : 'ABS DAY'}</Text>
            <Text style={st.heroV}>{etaLabel || 'Weigh in'}</Text>
            <Text style={[st.heroS, { color: onPace ? D.green : D.sub }]}>{onPace ? 'On pace' : last ? paceLine : 'Weigh in most mornings to track it'}</Text>
            {startW && goalW ? (
              <View style={st.journey}>
                <View><Text style={st.jV}>{startW}</Text><Text style={st.jL}>Start</Text></View>
                <View style={{ alignItems: 'center' }}><Text style={[st.jV, { color: D.text }]}>{last ? last.t.toFixed(1) : '–'}</Text><Text style={st.jL}>Now</Text></View>
                <View style={{ alignItems: 'flex-end' }}><Text style={st.jV}>{goalW}</Text><Text style={st.jL}>Goal</Text></View>
              </View>
            ) : null}
          </View>
          <View style={st.ring}>
            <Svg width={128} height={128} viewBox="0 0 128 128">
              <Circle cx={64} cy={64} r={R} stroke={D.track} strokeWidth={11} fill="none" />
              <Circle cx={64} cy={64} r={R} stroke={D.green} strokeWidth={11} fill="none" strokeLinecap="round"
                strokeDasharray={`${(CIRC * Math.max(pct, 1)) / 100} ${CIRC}`} transform="rotate(-90 64 64)" />
            </Svg>
            <View style={st.ringIn}><Text style={st.ringV}>{pct}<Text style={st.ringU}>%</Text></Text><Text style={st.jL}>there</Text></View>
          </View>
        </Pressable>

        {/* Trend weight */}
        <View style={st.card}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={st.k}>TREND WEIGHT</Text>
              <Text style={st.bigV}>{last ? last.t.toFixed(1) : '––'}<Text style={st.bigU}> lbs</Text></Text>
            </View>
            {rate != null && (
              <View style={[st.rateChip, !goodDir(rate) && Math.abs(rate) > 0.05 && { backgroundColor: 'rgba(255,90,79,0.14)' }]}>
                <Text style={[st.rateT, !goodDir(rate) && Math.abs(rate) > 0.05 && { color: D.fuel }]}>{rate > 0 ? '+' : '−'}{Math.abs(rate).toFixed(1)} lbs/wk</Text>
              </View>
            )}
          </View>
          <View style={[st.seg, { marginTop: 14 }]}>
            {RANGES.map(([l, d]) => (
              <Pressable key={l} accessibilityRole="tab" accessibilityState={{ selected: range === d }} onPress={() => setRange(d)} style={[st.segB, range === d && st.segOn]}>
                <Text style={[st.segT, range === d && { color: '#000' }]}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ marginTop: 10 }}>
            {series.length ? <TrendChart dark series={series} days={range} goal={goalW} rate={rate} height={190} /> : (
              <Pressable onPress={() => router.push('/weigh-in')} style={{ paddingVertical: 20 }}>
                <Text style={st.small}>The scale jumps day to day. Weigh in most mornings and the trend line smooths it into the truth.</Text>
              </Pressable>
            )}
          </View>
          {!!series.length && (
            <View style={st.changes}>
              {changes.map(([l, v], k) => (
                <View key={l} style={[{ flex: 1, alignItems: 'center', gap: 2 }, k > 0 && { borderLeftWidth: 1, borderLeftColor: D.line }]}>
                  <Text style={[st.chV, v != null && v !== 0 && { color: goodDir(v) ? D.green : D.fuel }]}>{v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`}</Text>
                  <Text style={st.jL}>{l}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Three numbers */}
        <View style={st.grid}>
          <Pressable accessibilityRole="button" onPress={() => lifts[0] && router.push({ pathname: '/exercise', params: { id: lifts[0].id } })} style={st.tile}>
            <View style={[st.tDot, { backgroundColor: D.train }]} />
            <Text style={[st.tileV, strength && strength.pct > 0 && { color: D.train }]}>{strength ? `${strength.pct > 0 ? '+' : ''}${strength.pct}%` : '–'}</Text>
            <Text style={st.tileK}>Strength</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/measure')} style={st.tile}>
            <View style={[st.tDot, { backgroundColor: D.move }]} />
            <Text style={[st.tileV, waistCh != null && waistCh < 0 && { color: D.move }]}>{waistCh != null ? `${waistCh > 0 ? '+' : '−'}${Math.abs(waistCh)}"` : mLast?.waist != null ? `${mLast.waist}"` : '–'}</Text>
            <Text style={st.tileK}>Waist</Text>
          </Pressable>
          <View style={st.tile}>
            <View style={[st.tDot, { backgroundColor: D.fuel }]} />
            <Text style={st.tileV}>{maint ? fmt(maint.kcal) : '–'}</Text>
            <Text style={st.tileK}>{maint ? 'Maintenance' : `${Math.max(0, 10 - logDays)} days to go`}</Text>
          </View>
        </View>

        {/* Weekly calorie check */}
        {adapt.who !== 'coached' && (
          <View style={st.card}>
            <View style={st.cardHead}><Text style={st.k}>WEEKLY CALORIE CHECK</Text><Text style={st.headR}>{fmt(Number(String(plan.kcal).replace(/\D/g, '')) || 0)} cal</Text></View>
            {adapt.kind === 'adjust' && !kept && adapt.who === 'self' ? (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={st.kOld}>{fmt(adapt.from)}</Text>
                  <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M5 12h14M13 6l6 6-6 6" stroke={D.text} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
                  <Text style={st.kNew}>{fmt(adapt.to)}</Text>
                  <Text style={st.small}>cal a day</Text>
                </View>
                <Text style={st.body}>{adapt.why} Protein stays at {plan.protein} g and your meals re-size to match.</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => accept(adapt.to)} style={[st.btnW, { flex: 1 }]}>
                    {busy ? <ActivityIndicator color="#000" /> : <Text style={st.btnWT}>Use {fmt(adapt.to)}</Text>}
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => { setKept(true); track('adaptive_keep'); }} style={st.btnGhost}><Text style={st.btnGhostT}>Keep {fmt(adapt.from)}</Text></Pressable>
                </View>
              </View>
            ) : adapt.kind === 'on_track' ? (
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <View style={st.okDot}><Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#000" strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
                <Text style={[st.body, { flex: 1 }]}>{adapt.why}</Text>
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {adapt.kind === 'need_data' && (
                  <View style={st.dotsRow}>{Array.from({ length: 8 }, (_, k) => <View key={k} style={[st.wDot, k < Math.min(adapt.have, 8) && { backgroundColor: D.green }]} />)}
                    <Text style={[st.small, { marginLeft: 6 }]}>{Math.min(adapt.have, 8)} of 8 weigh-ins</Text></View>
                )}
                <Text style={st.body}>{adapt.kind === 'adjust' && adapt.who === 'free' ? `Your trend says ${fmt(adapt.to)} calories would fit you better. Your plan adjusts this for you every week.` : adapt.why}</Text>
              </View>
            )}
            {adapt.who === 'free' && adapt.kind !== 'need_data' && (
              <Pressable accessibilityRole="button" onPress={() => router.push('/unlock')} style={[st.btnGhost, { marginTop: 14 }]}><Text style={st.btnGhostT}>Turn on weekly adjustments</Text></Pressable>
            )}
          </View>
        )}

        {/* Photos */}
        <View style={st.card}>
          <View style={st.cardHead}><Text style={st.k}>PROGRESS PHOTOS</Text><More onPress={() => router.push('/photos')} /></View>
          {firstP ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Compare your photos" onPress={() => router.push('/photos')} style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {[firstP, lastP].map((p, k) => (
                  <View key={k} style={st.ph}>
                    {p ? <Image source={p.src} style={FILL} resizeMode="cover" /> : <Text style={st.small}>Next photo week</Text>}
                    {!!p && <Text style={st.phTag}>{k === 0 ? 'START' : 'NOW'} · WK {p.week}</Text>}
                  </View>
                ))}
              </View>
              <View style={st.btnW}><Text style={st.btnWT}>Compare side by side</Text></View>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => router.push('/photos')} style={{ gap: 12 }}>
              <Text style={st.body}>Front, side and back. Same spot, same light. Week 1 next to week 12 is the picture you'll want.</Text>
              <View style={st.btnW}><Text style={st.btnWT}>Take week {Math.min(12, Math.max(1, week))} photos</Text></View>
            </Pressable>
          )}
        </View>

        {/* Strength: personal bests + weekly volume */}
        <View style={st.card}>
          <View style={st.cardHead}><Text style={st.k}>STRENGTH</Text><Text style={st.headR}>Estimated max</Text></View>
          {!lifts.length && <Text style={st.body}>Log your first workout and your best lifts show up here, week by week.</Text>}
          {lifts.map((l, k) => {
            const pctUp = l.first ? Math.round((l.gain / l.first) * 100) : 0;
            return (
              <Pressable key={l.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/exercise', params: { id: l.id } })} style={[st.row, k > 0 && st.rowLine]}>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={st.rowT} numberOfLines={1}>{exName(l.id, plan)}</Text>
                  <Text style={st.small}>{l.gain > 0 ? `${fmt(l.first)} → ${fmt(l.last)} lbs` : `${fmt(l.last)} lbs`}</Text>
                </View>
                <DrawSpark pts={l.pts.map((p) => p.e)} color={D.train} />
                {pctUp > 0 ? <Text style={st.pr}>+{pctUp}%</Text> : <View style={{ width: 50 }} />}
              </Pressable>
            );
          })}
          <View style={[st.rowLine, { paddingTop: 14, marginTop: lifts.length ? 4 : 12 }]}>
            <Text style={[st.small, { marginBottom: 10 }]}>Weight lifted per week</Text>
            <WeekBars dark values={Array.from({ length: 12 }, (_, k) => vol[k + 1] || null)} week={week} format={(n) => `${Math.round(n / 1000)}k`} />
          </View>
        </View>

        {/* Measurements */}
        <View style={st.card}>
          <View style={st.cardHead}><Text style={st.k}>MEASUREMENTS</Text><More onPress={() => router.push('/measure')} /></View>
          {measures.length ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/measure')}>
              {(['waist', 'chest', 'arms', 'hips', 'thighs'] as const).filter((k) => mLast?.[k] != null).map((k, j) => {
                const pts = measures.map((m) => m[k]).filter((n): n is number => n != null);
                const c = pts.length > 1 ? Math.round((pts[pts.length - 1] - pts[0]) * 100) / 100 : 0;
                const good = k === 'waist' || k === 'hips' ? c < 0 : c > 0;
                return (
                  <View key={k} style={[st.row, j > 0 && st.rowLine]}>
                    <Text style={[st.rowT, { flex: 1, textTransform: 'capitalize' }]}>{k}</Text>
                    {pts.length > 1 && <DrawSpark pts={pts} color={good ? D.move : D.faint} />}
                    <Text style={[st.rowT, { width: 58, textAlign: 'right' }]}>{pts[pts.length - 1]}"</Text>
                    {c !== 0 ? <Text style={[st.pr, { color: good ? D.move : D.sub, backgroundColor: good ? 'rgba(106,140,255,0.14)' : D.track }]}>{c > 0 ? '+' : ''}{c}</Text> : <View style={{ width: 50 }} />}
                  </View>
                );
              })}
              <Text style={[st.small, { marginTop: 8 }]}>Last measured {new Date(mLast.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. Every 2 weeks is plenty.</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => router.push('/measure')} style={{ gap: 12 }}>
              <Text style={st.body}>The scale can stall while your waist keeps shrinking. A tape every 2 weeks shows the fat loss the scale hides.</Text>
              <View style={st.btnW}><Text style={st.btnWT}>Add measurements</Text></View>
            </Pressable>
          )}
        </View>

        {/* Weekly recap */}
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/recap', params: { m: isoDate(recapMonday) } })} style={[st.card, st.recap]}>
          <View style={st.recapIco}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M4 19h16M6 15l4-4 3 3 5-6" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.rowT}>{recapMonday.getTime() < mondayOf().getTime() ? "Last week's recap" : 'Your week so far'}</Text>
            <Text style={st.small}>Workouts, PRs, days stacked. Share it.</Text>
          </View>
          <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M9 5.5l6.5 6.5L9 18.5" stroke={D.faint} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>

        <CoachCard dark where="progress" title={pct > 0 && pct < 100 ? `${100 - pct}% to go. Want me to get you there?` : 'Want me to get you to your abs date?'}
          body="12 weeks with me. Follow the plan and miss your abs date, and I'll coach you up to 12 more weeks for free." />

        {!!rows.length && (
          <View style={st.card}>
            <View style={st.cardHead}><Text style={st.k}>CHECK-INS</Text><Text style={st.headR}>{rows.length} done</Text></View>
            {[...rows].reverse().map((r, k) => (
              <View key={r.id} style={[st.row, k > 0 && st.rowLine]}>
                <Text style={[st.rowT, { width: 84 }]}>Week {r.week}</Text>
                <Text style={[st.small, { flex: 1 }]}>{r.weight != null ? `${Number(r.weight).toFixed(1)} lbs` : '–'}</Text>
                {r.workouts != null && <Text style={st.small}>{r.workouts} workouts</Text>}
              </View>
            ))}
          </View>
        )}
        {coached && <Text style={[st.small, { textAlign: 'center' }]}>Boon sees your trend, lifts and photos with every check-in.</Text>}
      </MotionScroll>
    </View>
  );
}

const More = ({ onPress }: { onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={st.more}>
    <Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={D.text} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
  </Pressable>
);

const FILL = { position: 'absolute' as const, top: 0, left: 0, width: '100%' as const, height: '100%' as const };

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, backgroundColor: D.bg },
  title: { fontFamily: F.black, fontSize: 32, letterSpacing: -1.2, color: D.text },
  weighBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 15, borderRadius: 19, backgroundColor: '#ffffff' },
  weighBtnT: { fontFamily: F.bold, fontSize: 14, color: '#000' },
  k: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 1.8, color: D.sub },
  card: { backgroundColor: D.card, borderRadius: 24, borderWidth: 1, borderColor: D.line, padding: 20 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, minHeight: 28 },
  headR: { fontFamily: F.semi, fontSize: 13, color: D.sub },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: D.card, borderRadius: 24, borderWidth: 1, borderColor: D.line, padding: 20 },
  heroV: { fontFamily: F.black, fontSize: 32, letterSpacing: -1, color: D.text },
  heroS: { fontFamily: F.bold, fontSize: 13.5 },
  journey: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: D.line },
  jV: { fontFamily: F.bold, fontSize: 15, color: D.sub, fontVariant: ['tabular-nums'] },
  jL: { fontFamily: F.semi, fontSize: 11, color: D.faint, marginTop: 1 },
  ring: { width: 128, height: 128, alignItems: 'center', justifyContent: 'center' },
  ringIn: { position: 'absolute', alignItems: 'center' },
  ringV: { fontFamily: F.black, fontSize: 30, letterSpacing: -0.8, color: D.text },
  ringU: { fontFamily: F.bold, fontSize: 15, color: D.sub },
  bigV: { fontFamily: F.black, fontSize: 40, letterSpacing: -1.2, color: D.text, fontVariant: ['tabular-nums'] },
  bigU: { fontFamily: F.semi, fontSize: 16, letterSpacing: 0, color: D.sub },
  rateChip: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: 'rgba(47,209,127,0.14)', justifyContent: 'center', marginTop: 2 },
  rateT: { fontFamily: F.bold, fontSize: 13, color: D.green },
  seg: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: D.track, borderRadius: 12, padding: 3 },
  segB: { paddingHorizontal: 14, height: 30, borderRadius: 9, justifyContent: 'center' },
  segOn: { backgroundColor: '#ffffff' },
  segT: { fontFamily: F.bold, fontSize: 12.5, color: D.sub },
  changes: { flexDirection: 'row', marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: D.line },
  chV: { fontFamily: F.black, fontSize: 19, color: D.text, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: 20, backgroundColor: D.card, borderWidth: 1, borderColor: D.line, paddingVertical: 16, paddingHorizontal: 14, gap: 4 },
  tDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  tileV: { fontFamily: F.black, fontSize: 22, letterSpacing: -0.6, color: D.text, fontVariant: ['tabular-nums'] },
  tileK: { fontFamily: F.semi, fontSize: 12, color: D.sub },
  small: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: D.sub },
  body: { fontFamily: F.medium, fontSize: 14.5, lineHeight: 21, color: D.sub },
  kOld: { fontFamily: F.bold, fontSize: 19, color: D.faint, textDecorationLine: 'line-through' },
  kNew: { fontFamily: F.black, fontSize: 26, color: D.text },
  okDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: D.green, alignItems: 'center', justifyContent: 'center' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: D.track },
  btnW: { height: 48, borderRadius: 24, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  btnWT: { fontFamily: F.bold, fontSize: 15, color: '#000' },
  btnGhost: { height: 48, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1, borderColor: D.line, backgroundColor: D.track, alignItems: 'center', justifyContent: 'center' },
  btnGhostT: { fontFamily: F.bold, fontSize: 15, color: D.text },
  more: { width: 28, height: 28, borderRadius: 14, backgroundColor: D.track, alignItems: 'center', justifyContent: 'center' },
  ph: { flex: 1, aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: D.track, alignItems: 'center', justifyContent: 'center' },
  phTag: { position: 'absolute', left: 8, bottom: 8, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#fff', backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  recap: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  recapIco: { width: 44, height: 44, borderRadius: 14, backgroundColor: D.fuel, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: D.line },
  rowT: { fontFamily: F.bold, fontSize: 15, color: D.text },
  pr: { width: 50, textAlign: 'center', fontFamily: F.bold, fontSize: 12, color: D.train, backgroundColor: 'rgba(47,209,127,0.14)', paddingVertical: 4, borderRadius: 7, overflow: 'hidden' },
});
