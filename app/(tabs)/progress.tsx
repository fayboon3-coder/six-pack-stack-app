import { absDateOf } from '../../src/lib/quiz';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Polyline } from 'react-native-svg';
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

  return (
    <Page style={{ gap: 20, paddingHorizontal: 20 }} header={<PageTitle title="Progress" right={
      <Pressable accessibilityRole="button" onPress={() => router.push('/weigh-in')} style={st.weighBtn} hitSlop={6}>
        <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth={2.8} strokeLinecap="round" /></Svg>
        <Text style={st.weighBtnT}>Weigh in</Text>
      </Pressable>} />}>

      {/* Trend weight: the number, the pace, the chart */}
      <View style={st.dash}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Text style={st.dashK}>Trend weight</Text>
            <Text style={st.dashV}>{last ? last.t.toFixed(1) : '––'}<Text style={st.dashU}> lbs</Text></Text>
          </View>
          {rate != null && (
            <View style={[st.rateChip, rate > 0.05 && !((profile?.quiz as any)?.goal || '').startsWith('Build') && { backgroundColor: '#fdecea' }]}>
              <Text style={[st.rateT, rate > 0.05 && !((profile?.quiz as any)?.goal || '').startsWith('Build') && { color: C.red }]}>{rate > 0 ? '+' : '−'}{Math.abs(rate).toFixed(1)} lbs/wk</Text>
            </View>
          )}
        </View>
        <Text style={st.dashS}>{building ? (eta ? `On pace for ${goalW} lbs by ${shortD(eta)}` : last ? paceLine : 'Weigh in most mornings to see your trend.') : eta ? `On pace for abs by ${shortD(eta)}${goalW ? ` (${goalW} lbs)` : ''}` : last ? paceLine : absPlanned ? `Your abs date: ${absPlanned}. Weigh in most mornings to track it.` : 'Weigh in most mornings to see your trend.'}</Text>
        <View style={[st.seg, { alignSelf: 'flex-start', marginTop: 14 }]}>
          {RANGES.map(([l, d]) => (
            <Pressable key={l} accessibilityRole="tab" accessibilityState={{ selected: range === d }} onPress={() => setRange(d)} style={[st.segB, range === d && st.segOn]}>
              <Text style={[st.segT, range === d && { color: '#fff' }]}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 8 }}>
          {series.length ? <TrendChart series={series} days={range} goal={goalW} rate={rate} height={180} /> : (
            <Pressable onPress={() => router.push('/weigh-in')} style={{ gap: 8 }}>
              <TrendExplainer height={130} />
              <Text style={st.small}>The scale jumps day to day. The trend line smooths it into the truth.</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Four numbers that matter */}
      <View style={st.grid}>
        <Pressable accessibilityRole="button" onPress={() => lifts[0] && router.push({ pathname: '/exercise', params: { id: lifts[0].id } })} style={st.tile}>
          <Text style={st.tileK}>Strength</Text>
          <Text style={[st.tileV, strength && strength.pct > 0 && { color: C.green }]}>{strength ? `${strength.pct > 0 ? '+' : ''}${strength.pct}%` : '–'}</Text>
          <Text style={st.tileS}>{strength ? 'since you started' : 'after 2 workouts'}</Text>
        </Pressable>
        <View style={st.tile}>
          <Text style={st.tileK}>Maintenance</Text>
          <Text style={st.tileV}>{maint ? fmt(maint.kcal) : '–'}</Text>
          <Text style={st.tileS}>{maint ? 'calories a day' : `${Math.max(0, 10 - logDays)} more days of food`}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/measure')} style={st.tile}>
          <Text style={st.tileK}>Waist</Text>
          <Text style={[st.tileV, waistCh != null && waistCh < 0 && { color: C.green }]}>{waistCh != null ? `${waistCh > 0 ? '+' : '−'}${Math.abs(waistCh)}"` : mLast?.waist != null ? `${mLast.waist}"` : '–'}</Text>
          <Text style={st.tileS}>{waistCh != null ? 'since you started' : 'tap to measure'}</Text>
        </Pressable>
        <View style={st.tile}>
          <Text style={st.tileK}>Goal</Text>
          <Text style={st.tileV}>{goalW ? `${pct}%` : '–'}</Text>
          <Text style={st.tileS}>{goalW ? `of the way to ${goalW}` : 'set in your plan'}</Text>
        </View>
      </View>

      {/* Weekly calorie check */}
      {adapt.who !== 'coached' && (
      <Panel title="Weekly calorie check" right={`${fmt(Number(String(plan.kcal).replace(/\D/g, '')) || 0)} cal`}>
        {(adapt.who as string) === 'coached' ? (
          <Text style={st.body}>I set your calories myself. I look at this trend with your check-in every Sunday and tell you if anything changes.</Text>
        ) : adapt.kind === 'adjust' && !kept && adapt.who === 'self' ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={st.kOld}>{fmt(adapt.from)}</Text>
              <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M5 12h14M13 6l6 6-6 6" stroke={C.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
              <Text style={st.kNew}>{fmt(adapt.to)}</Text>
              <Text style={st.small}>calories a day</Text>
            </View>
            <Text style={st.body}>{adapt.why} Protein stays at {plan.protein} g and your meals re-size to match.</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => accept(adapt.to)} style={[st.btnRed, { flex: 1 }]}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={st.btnRedT}>Use {fmt(adapt.to)}</Text>}
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setKept(true); track('adaptive_keep'); }} style={st.btnGhost}><Text style={st.btnGhostT}>Keep {fmt(adapt.from)}</Text></Pressable>
            </View>
          </View>
        ) : adapt.kind === 'on_track' ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={st.okDot}><Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
            <Text style={[st.body, { flex: 1 }]}>{adapt.why} {adapt.who === 'free' ? 'With your plan running, this check adjusts your calories every week.' : ''}</Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {adapt.kind === 'need_data' && (
              <View style={{ gap: 8 }}>
                <DotTrack total={8} have={Math.min(adapt.have, 8)} size={14} label={`${Math.min(adapt.have, 8)} of 8 weigh-ins`} />
                <Text style={st.lbl}>{Math.min(adapt.have, 8)} of 8 weigh-ins</Text>
              </View>
            )}
            <Text style={st.body}>{adapt.kind === 'adjust' && adapt.who === 'free' ? `Your trend says ${fmt(adapt.to)} calories would fit you better. Your plan adjusts this for you every week.` : adapt.why}</Text>
          </View>
        )}
        {adapt.who === 'free' && adapt.kind !== 'need_data' && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/unlock')} style={[st.btnGhost, { marginTop: 12 }]}><Text style={st.btnGhostT}>Start my plan</Text></Pressable>
        )}
      </Panel>
      )}

      {/* Photos */}
      <Panel title="Progress photos" onMore={() => router.push('/photos')}>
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
            <View style={st.btnNavy}><Text style={st.btnNavyT}>Compare side by side</Text></View>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push('/photos')} style={[st.empty, { gap: 12 }]}>
            <PhotoSlots week={week} />
            <View style={{ gap: 4 }}>
              <Text style={st.emptyT}>Four photos tell the whole story</Text>
              <Text style={st.small}>Front, side and back. Same spot, same light. Week 1 next to week 12 is the picture you'll want.</Text>
            </View>
            <View style={st.btnNavy}><Text style={st.btnNavyT}>Take week {Math.min(12, Math.max(1, week))} photos</Text></View>
          </Pressable>
        )}
      </Panel>

      {/* Measurements */}
      <Panel title="Measurements" onMore={() => router.push('/measure')}>
        {measures.length ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/measure')} style={{ gap: 4 }}>
            {(['waist', 'chest', 'arms', 'hips', 'thighs'] as const).filter((k) => mLast?.[k] != null).map((k, j) => {
              const pts = measures.map((m) => m[k]).filter((n): n is number => n != null);
              const ch = pts.length > 1 ? Math.round((pts[pts.length - 1] - pts[0]) * 100) / 100 : 0;
              const good = k === 'waist' || k === 'hips' ? ch < 0 : ch > 0;
              return (
                <View key={k} style={[st.lift, j > 0 && st.line0]}>
                  <Text style={[st.liftT, { flex: 1, textTransform: 'capitalize' }]}>{k}</Text>
                  {pts.length > 1 && <DrawSpark pts={pts} color={good ? C.green : C.muted} />}
                  <Text style={[st.liftT, { width: 54, textAlign: 'right' }]}>{pts[pts.length - 1]}"</Text>
                  {ch !== 0 ? <Text style={[st.pr, !good && { color: C.muted, backgroundColor: '#eef0f4' }]}>{ch > 0 ? '+' : ''}{ch}</Text> : <View style={{ width: 46 }} />}
                </View>
              );
            })}
            <Text style={st.small}>Last measured {new Date(mLast.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. Every 2 weeks is plenty.</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => router.push('/measure')} style={{ gap: 10 }}>
            <Text style={st.body}>The scale can stall while your waist keeps shrinking. A tape measure every 2 weeks shows the fat loss the scale hides.</Text>
            <View style={st.btnNavy}><Text style={st.btnNavyT}>Add measurements</Text></View>
          </Pressable>
        )}
      </Panel>

      {/* Weekly recap */}
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/recap', params: { m: isoDate(recapMonday) } })} style={st.recap}>
        <LinearGradient colors={['#e2433b', '#b32a33']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.recapIco}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M4 19h16M6 15l4-4 3 3 5-6" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={st.recapT}>{recapMonday.getTime() < mondayOf().getTime() ? "Last week's recap" : 'Your week so far'}</Text>
          <Text style={st.small}>Workouts, PRs, days stacked, trend. Share it.</Text>
        </View>
        <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={C.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
      </Pressable>

      {/* Strength */}
      <Panel title="Strength" right="Estimated max" bodyStyle={{ paddingVertical: 4 }}>
        {!lifts.length && (
          <View style={{ paddingVertical: 12, gap: 12 }}>
            <WeekBars values={Array.from({ length: 12 }, () => null)} week={week} />
            <Text style={st.small}>Your plan adds a little weight or a rep every week. Log your first workout and these bars fill in with what you actually lift.</Text>
          </View>
        )}
        {lifts.map((l, k) => {
          const pctUp = l.first ? Math.round((l.gain / l.first) * 100) : 0;
          return (
            <Pressable key={l.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/exercise', params: { id: l.id } })} style={[st.lift, k < lifts.length - 1 && st.line]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.liftT} numberOfLines={1}>{exName(l.id, plan)}</Text>
                <Text style={st.small}>{l.gain > 0 ? `${fmt(l.first)} → ${fmt(l.last)} lbs` : `${fmt(l.last)} lbs`}</Text>
              </View>
              <DrawSpark pts={l.pts.map((p) => p.e)} color={C.green} />
              {pctUp > 0 ? <Text style={st.pr}>+{pctUp}%</Text> : <View style={{ width: 46 }} />}
            </Pressable>
          );
        })}
        {logs.length > 0 && (
          <View style={[st.line0, { paddingTop: 14, paddingBottom: 10 }]}>
            <Text style={st.lbl}>Weight lifted per week</Text>
            <View style={{ marginTop: 10 }}>
              <WeekBars values={Array.from({ length: 12 }, (_, k) => vol[k + 1] || null)} week={week} format={(n) => `${Math.round(n / 1000)}k`} />
            </View>
          </View>
        )}
      </Panel>

      <CoachCard where="progress" title={pct > 0 && pct < 100 ? `${100 - pct}% to go. Want me to get you there?` : 'Want me to get you to your abs date?'}
        body="12 weeks with me. Follow the plan and miss your abs date, and I'll coach you up to 12 more weeks for free." />

      {!!rows.length && (
        <Panel title="Check-ins" right={`${rows.length} done`} bodyStyle={{ paddingVertical: 4 }}>
          {[...rows].reverse().map((r, k) => (
            <View key={r.id} style={[st.lift, k < rows.length - 1 && st.line]}>
              <Text style={[st.liftT, { width: 84, flex: 0 }]}>Week {r.week}</Text>
              <Text style={[st.small, { flex: 1 }]}>{r.weight != null ? `${Number(r.weight).toFixed(1)} lbs` : '–'}</Text>
              {r.workouts != null && <Text style={st.small}>{r.workouts} workouts</Text>}
            </View>
          ))}
        </Panel>
      )}
      {coached && <Text style={[st.small, { textAlign: 'center', color: C.muted }]}>Boon sees your trend, lifts and photos with every check-in.</Text>}
    </Page>
  );
}

const FILL = { position: 'absolute' as const, top: 0, left: 0, width: '100%' as const, height: '100%' as const };

const st = StyleSheet.create({
  dash: { borderRadius: 22, backgroundColor: C.card, padding: 20 },
  dashK: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  dashV: { fontFamily: F.black, fontSize: 40, letterSpacing: -1.2, color: C.ink, fontVariant: ['tabular-nums'] },
  dashU: { fontFamily: F.semi, fontSize: 17, letterSpacing: 0, color: C.muted },
  dashS: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.ink, marginTop: 2 },
  rateChip: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: '#e7f6ee', justifyContent: 'center', marginTop: 4 },
  rateT: { fontFamily: F.bold, fontSize: 13, color: C.green },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { width: '47%', flexGrow: 1, borderRadius: 20, backgroundColor: C.card, paddingVertical: 18, paddingHorizontal: 18, gap: 4 },
  tileK: { fontFamily: F.semi, fontSize: 13, color: C.muted },
  tileV: { fontFamily: F.black, fontSize: 28, letterSpacing: -0.8, color: C.ink, fontVariant: ['tabular-nums'] },
  tileS: { fontFamily: F.medium, fontSize: 13, lineHeight: 17, color: C.muted },
  weighBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 16, borderRadius: 21, backgroundColor: C.red },
  weighBtnT: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  hero: { borderRadius: 24, padding: 20 },
  heroK: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.2, color: 'rgba(255,255,255,0.7)' },
  heroChip: { fontFamily: F.bold, fontSize: 12, color: '#fff', backgroundColor: 'rgba(31,157,95,0.35)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  heroV: { fontFamily: F.black, fontSize: 52, letterSpacing: -1.5, color: '#fff', marginTop: 4 },
  heroU: { fontFamily: F.bold, fontSize: 18, letterSpacing: 0, color: 'rgba(255,255,255,0.75)' },
  heroPace: { fontFamily: F.semi, fontSize: 15, color: '#ffffff' },
  heroArrow: { fontFamily: F.bold, fontSize: 28, color: 'rgba(255,255,255,0.45)' },
  heroTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  heroFill: { height: 8, borderRadius: 4, backgroundColor: '#e2433b' },
  heroSm: { fontFamily: F.medium, fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)' },
  heroSmK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.7)' },
  heroEta: { fontFamily: F.xbold, fontSize: 20, color: '#fff', marginTop: 2 },
  heroCta: { height: 46, paddingHorizontal: 18, borderRadius: 23, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  heroCtaDone: { backgroundColor: 'rgba(31,157,95,0.9)' },
  heroCtaT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  seg: { flexDirection: 'row', backgroundColor: '#e8eaf0', borderRadius: 10, padding: 3 },
  segB: { paddingHorizontal: 10, height: 28, borderRadius: 8, justifyContent: 'center' },
  segOn: { backgroundColor: C.navy },
  segT: { fontFamily: F.bold, fontSize: 12, color: C.ink },
  legend: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', marginTop: 6 },
  leg: { fontFamily: F.medium, fontSize: 12, color: C.ink },
  empty: { gap: 6, paddingVertical: 6 },
  emptyT: { fontFamily: F.xbold, fontSize: 17, color: C.ink },
  small: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.ink },
  body: { fontFamily: F.medium, fontSize: 15, lineHeight: 22, color: C.ink },
  kOld: { fontFamily: F.bold, fontSize: 20, color: C.muted, textDecorationLine: 'line-through' },
  kNew: { fontFamily: F.black, fontSize: 28, color: C.ink },
  okDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  btnRed: { height: 48, borderRadius: 24, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  btnRedT: { fontFamily: F.bold, fontSize: 16, color: '#fff' },
  btnGhost: { height: 48, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1.5, borderColor: '#d5d9e3', alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  btnGhostT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  btnNavy: { height: 46, borderRadius: 23, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  btnNavyT: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  ph: { flex: 1, aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: '#e8eaf0', alignItems: 'center', justifyContent: 'center' },
  phTag: { position: 'absolute', left: 8, bottom: 8, fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#fff', backgroundColor: 'rgba(20,28,51,0.8)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  recap: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  recapIco: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  recapT: { fontFamily: F.xbold, fontSize: 17, color: C.ink },
  lift: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  liftT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  line: { borderBottomWidth: 1, borderBottomColor: '#e9ebf1' },
  line0: { borderTopWidth: 1, borderTopColor: '#e9ebf1' },
  pr: { width: 46, textAlign: 'center', fontFamily: F.bold, fontSize: 12, color: C.green, backgroundColor: '#e7f6ee', paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  lbl: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  bar: { width: '100%', borderRadius: 6 },
  barV: { fontFamily: F.semi, fontSize: 10, color: C.muted },
  barL: { fontFamily: F.medium, fontSize: 11, color: C.ink },
});
