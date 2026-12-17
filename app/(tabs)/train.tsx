import React, { useCallback, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useAuth } from '../../src/lib/auth';
import { E, F } from '../../src/lib/theme';
import NoPlan from '../../src/components/NoPlan';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { D } from '../../src/components/HomeWhoop';
import { phaseOf, repsOf, setsFor, todayIndex, weekOf } from '../../src/lib/program';
import { dayMeta, thumb, MUSCLE_COLOR } from '../../src/lib/workoutMeta';
import { isoDate, loggedDays } from '../../src/lib/logs';
import { isLocked } from '../../src/lib/access';
import { LockedWeek } from '../../src/components/Offers';
import CustomizeCard from '../../src/components/CustomizeCard';
import { canEditTraining } from '../../src/lib/trainingSave';
import { trainingDows } from '../../src/lib/daily';
import { CoachCard } from '../../src/components/Coach';
import { heroPhoto } from '../../src/lib/heroPhotos';
import { Drift, MotionScroll, Ping, Press, Reveal } from '../../src/components/motion';
import { workoutHD } from '../../src/lib/hd';
import Pic from '../../src/components/Pic';
import { DumbbellIcon } from '../../src/components/icons';

const LOGO = require('../../assets/logo-b.png');
const LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EQUIP: Record<string, string> = { gym: 'Gym', db: 'Home', bw: 'No equipment' };

/** Boon's line for the day: one clear progression cue for where they are in the 12 weeks. */
export function boonNote(week: number) {
  if (week === 1) return 'Week 1. Pick weights you could lift for 2 more reps. Learn the moves first.';
  if (week === 4 || week === 8) return `Week ${week}. Re-set week: same moves, own every rep. Next week we push again.`;
  if (week >= 11) return `Week ${week}. Home stretch. Match or beat last week on every set.`;
  return `Week ${week}. Hit the top of the rep range last week? Add 5 lbs today.`;
}

/** Monday of this week (local), as a Date at noon. */
export function mondayOf(now = new Date()) {
  const m = new Date(now); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m;
}

const DEMO = process.env.EXPO_PUBLIC_DEMO === '1' && process.env.EXPO_PUBLIC_DEMO_FRESH !== '1';
const dowOf = (t: string) => Math.max(0, SHORT.findIndex((s) => s.toLowerCase() === t.trim().slice(0, 3).toLowerCase()));

/** Programs · Training: the 12 weeks, today's session as a photo, and every day of the week. */
export default function Train() {
  const { plan, profile, session } = useAuth();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<number | null>(null);

  useFocusEffect(useCallback(() => {
    if (DEMO && plan) {
      const today = (new Date().getDay() + 6) % 7;
      setDone(new Set(plan.train.d.filter((d) => (dowOf(d.t) + 6) % 7 < today).map((d) => d.t)));
      return;
    }
    if (!session) return;
    loggedDays(session.user.id, isoDate(mondayOf())).then((r) => setDone(new Set(r.map((x) => x.day_label)))).catch(() => {});
  }, [session, plan]));

  if (!plan) return <NoPlan name={profile?.first_name} />;
  const week = weekOf(plan.train.s);
  const phase = phaseOf(week);
  const { index, isToday } = todayIndex(plan);
  const days = plan.train.d;
  const metas = days.map((d) => dayMeta(d, plan.train.c));
  const locked = isLocked(profile, week);
  const open = (k: number) => (locked ? router.push('/unlock') : router.push({ pathname: '/day', params: { d: String(k) } }));
  const dows = trainingDows(plan);
  const todayDow = new Date().getDay();
  const equip = plan.train.cfg?.equip;
  const m = metas[index];
  const inPhase = ((week - 1) % 4) + 1;
  const order = [1, 2, 3, 4, 5, 6, 0];
  const doneToday = isToday && done.has(days[index].t);
  // Missed earlier this week (Mon-first week): offer to do it today instead of losing it.
  const monIdx = (todayDow + 6) % 7;
  const missed = locked ? -1 : days.findIndex((d) => { const di = (dowOf(d.t) + 6) % 7; return di < monIdx && !done.has(d.t); });

  const doneN = days.filter((d) => done.has(d.t)).length;
  const phaseName = ['Start', 'Stack', 'Six-Pack'][phase.n - 1];
  const k = sel ?? index;
  const w = metas[k];
  const kDone = done.has(days[k].t);
  const kToday = k === index && isToday;
  const kDow = dowOf(days[k].t);
  const totalSets = w.items.reduce((n, _x, i) => n + setsFor(days[k].x[i][1], i, plan, week), 0);
  const start = (i = 0) => (locked ? router.push('/unlock') : router.push({ pathname: '/workout', params: { d: String(k), i: String(i) } }));
  const tabH = 66 + Math.max(insets.bottom, 12);

  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <View style={[st.top, { paddingTop: insets.top + 10 }]}>
        <Text style={st.title} accessibilityRole="header">Train</Text>
        <View style={st.weekPill}><Text style={st.weekPillT}>Week {week}<Text style={{ color: D.sub }}> / 12  ·  {phaseName}</Text></Text></View>
      </View>
      <MotionScroll contentContainerStyle={{ paddingBottom: tabH + 110 }} showsVerticalScrollIndicator={false}>
        {/* Pick a day */}
        <View style={[st.gutter, { marginTop: 4 }]}>
          <View style={st.strip}>
            {order.map((dow) => {
              const dk = days.findIndex((x) => x.t.trim().slice(0, 3).toLowerCase() === SHORT[dow].toLowerCase());
              const train = dk >= 0 && dows.includes(dow);
              const isDone = train && done.has(days[dk].t);
              const on = train && dk === k;
              const today = dow === todayDow;
              let dot: React.ReactNode;
              if (on) dot = <View style={[st.dot, { backgroundColor: '#fff' }]}>{isDone ? <Check c="#000" /> : <Text style={[st.dTxt, { color: '#000' }]}>{dk + 1}</Text>}</View>;
              else if (isDone) dot = <View style={[st.dot, { backgroundColor: D.train }]}><Check c="#000" /></View>;
              else if (train) dot = <View style={[st.dot, st.dotTrain]}><Text style={st.dTxt}>{dk + 1}</Text></View>;
              else if (dow === 0) dot = <View style={st.dot}><Svg width={15} height={15} viewBox="0 0 24 24"><Rect x={3} y={7} width={18} height={13} rx={2.5} stroke={D.faint} strokeWidth={2.2} fill="none" /><Circle cx={12} cy={13.5} r={3.2} stroke={D.faint} strokeWidth={2.2} fill="none" /></Svg></View>;
              else dot = <View style={st.dot}><View style={st.rest} /></View>;
              return (
                <Press key={dow} disabled={!train && dow !== 0} onPress={() => (train ? setSel(dk) : router.push('/checkin'))}
                  accessibilityRole={train || dow === 0 ? 'button' : undefined} accessibilityState={{ selected: on }}
                  accessibilityLabel={`${SHORT[dow]}: ${train ? `${metas[dk].type}${isDone ? ', done' : ''}` : dow === 0 ? 'check-in day' : 'rest day'}`} style={st.col}>
                  <Text style={[st.letter, (today || on) && { color: D.text }]}>{LETTER[dow]}</Text>
                  {dot}
                  <View style={[st.todayBar, today && { backgroundColor: D.fuel }]} />
                </Press>
              );
            })}
          </View>
        </View>

        {missed >= 0 && sel === null && (!isToday || doneToday || missed !== index) && (
          <Reveal style={[st.gutter, { marginTop: 14 }]}>
            <Press accessibilityRole="button" onPress={() => setSel(missed)} scale={0.985} style={st.missed}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={st.missedK}>MISSED {SHORT[dowOf(days[missed].t)].toUpperCase()}</Text>
                <Text style={st.missedT}>{metas[missed].type}</Text>
                <Text style={st.missedS}>Do it today. Your week stays on track.</Text>
              </View>
              <View style={st.missedBtn}><Text style={st.missedBtnT}>Do it now</Text></View>
            </Press>
          </Reveal>
        )}

        {locked ? <View style={[st.gutter, { marginTop: 18 }]}><LockedWeek week={week} onUnlock={() => router.push('/unlock')} /></View> : (
          <>
            {/* The workout */}
            <View style={[st.gutter, { marginTop: 18 }]}>
              <View style={st.hero}>
                <Drift source={heroPhoto(w.muscles[0], equip)} hd={workoutHD(w.muscles[0], equip)} style={StyleSheet.absoluteFill} />
                <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.92)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
                <View style={st.heroTop}>
                  <View style={[st.chip, kDone && { backgroundColor: D.train }]}>
                    {kToday && !kDone && <Ping color={D.fuel} size={6} />}
                    <Text style={[st.chipT, kDone && { color: '#000' }]}>{kDone ? 'DONE' : kToday ? 'TODAY' : FULL[kDow].toUpperCase()}</Text>
                  </View>
                  <Text style={st.dayOf}>Day {k + 1} of {days.length}</Text>
                </View>
                <View style={{ padding: 18 }}>
                  <Text style={st.heroT}>{w.type}</Text>
                  <Text style={st.heroM}>{w.minutes} min  ·  {w.items.length} exercises  ·  {totalSets} sets</Text>
                </View>
              </View>
            </View>

            {/* Muscles worked */}
            <View style={[st.gutter, st.muscles]}>
              {w.muscles.slice(0, 5).map((x) => (
                <View key={x} style={st.mChip}><View style={[st.mDot, { backgroundColor: MUSCLE_COLOR[x] }]} /><Text style={st.mChipT}>{x}</Text></View>
              ))}
            </View>

            {/* Exercises */}
            <View style={[st.gutter, st.head]}>
              <Text style={st.h} accessibilityRole="header">EXERCISES</Text>
              <Text style={st.hR}>{equip ? EQUIP[equip] : 'Gym'}</Text>
            </View>
            <View style={st.gutter}>
              <View style={st.list}>
                {w.items.map((x, i) => {
                  const t = thumb(x.video);
                  const sets = setsFor(days[k].x[i][1], i, plan, week);
                  return (
                    <Press key={i} onPress={() => start(i)} accessibilityRole="button" accessibilityLabel={`${i + 1}. ${x.name}, ${sets} sets of ${repsOf(days[k].x[i][1])}`}
                      style={[st.ex, i > 0 && { borderTopWidth: 1, borderTopColor: D.line }]}>
                      <View style={[st.exPic, x.muscle && { backgroundColor: MUSCLE_COLOR[x.muscle] + '26' }]}>
                        <View style={st.exIcon}><DumbbellIcon color={x.muscle ? MUSCLE_COLOR[x.muscle] : D.sub} size={24} /></View>
                        {t ? <Image source={t} style={st.fill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
                        <View style={st.exNum}><Text style={st.exNumT}>{i + 1}</Text></View>
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                        <Text style={st.exT} numberOfLines={1}>{x.name}</Text>
                        <Text style={st.exS} numberOfLines={1}>{sets} sets  ·  {repsOf(days[k].x[i][1])} reps</Text>
                      </View>
                      <Arrow />
                    </Press>
                  );
                })}
              </View>
            </View>

            <View style={[st.gutter, { marginTop: 14 }]}>
              <View style={st.note}>
                <Image source={LOGO} style={{ width: 24, height: 24, borderRadius: 6 }} accessibilityIgnoresInvertColors />
                <Text style={st.noteT}><Text style={{ fontFamily: F.bold, color: D.text }}>Boon: </Text>{boonNote(week)}</Text>
              </View>
            </View>
          </>
        )}

        {/* The 12 weeks */}
        <View style={[st.gutter, st.head]}>
          <Text style={st.h} accessibilityRole="header">YOUR 12 WEEKS</Text>
          <Text style={st.hR}><Text style={{ color: D.train }}>{doneN}</Text> of {days.length} this week</Text>
        </View>
        <View style={st.gutter}>
          <View style={st.card}>
            <View style={st.phases}>
              {['Start', 'Stack', 'Six-Pack'].map((name, pk) => {
                const n = pk + 1;
                return (
                  <View key={name} style={{ flex: 1 }}>
                    <View style={st.segs}>
                      {[1, 2, 3, 4].map((wk) => {
                        const on = n < phase.n || (n === phase.n && wk < inPhase);
                        const now = n === phase.n && wk === inPhase;
                        return <View key={wk} style={[st.seg, on && { backgroundColor: D.train }, now && { backgroundColor: D.text }]} />;
                      })}
                    </View>
                    <Text style={[st.phase, n === phase.n && { color: D.text, fontFamily: F.bold }]}>{name}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        <View style={[st.gutter, { gap: 10, marginTop: 10 }]}>
          {canEditTraining(profile) && (
            <CustomizeCard dark tab="train" done={!!(plan.train.cfg?.prefer?.length || Object.keys(plan.train.cfg?.lifts || {}).length)} />
          )}
          {canEditTraining(profile) && (
            <Press accessibilityRole="button" onPress={() => router.push('/training')} style={st.edit}>
              <View style={{ flex: 1, gap: 3 }}><Text style={st.editT}>Change split, days or equipment</Text><Text style={st.exS}>Your plan rebuilds in seconds.</Text></View>
              <Text style={st.editR}>Edit</Text>
            </Press>
          )}
          <View style={{ marginTop: 6 }}>
            <CoachCard dark where="training" title="Stuck on a lift? I'll fix it."
              body="Coached clients send me their week every Sunday. I read it myself and change one thing at a time, so you never stall for long." />
          </View>
        </View>
      </MotionScroll>

      {/* Sticky start, like every top training app */}
      {!locked && (
        <View pointerEvents="box-none" style={[st.sticky, { bottom: tabH }]}>
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.9)', '#000']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
          <Press accessibilityRole="button" onPress={() => (kDone ? open(k) : start(0))} scale={0.98} style={st.cta}>
            {!kDone && <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M7 4.5v15l12.5-7.5z" fill="#000" /></Svg>}
            <Text style={st.ctaT}>{kDone ? 'See this workout' : kToday ? 'Start workout' : `Start ${w.type}`}</Text>
          </Press>
        </View>
      )}
    </View>
  );
}

const Check = ({ c }: { c: string }) => <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke={c} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const Arrow = () => <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M9 5.5l6.5 6.5L9 18.5" stroke={D.faint} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, backgroundColor: D.bg },
  title: { fontFamily: F.black, fontSize: 32, letterSpacing: -1.2, color: D.text },
  weekPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: D.card, borderWidth: 1, borderColor: D.line, justifyContent: 'center' },
  weekPillT: { fontFamily: F.bold, fontSize: 13, color: D.text },
  missed: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: D.card, borderWidth: 1, borderColor: 'rgba(255,90,79,0.45)' },
  missedK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: D.fuel },
  missedT: { fontFamily: F.black, fontSize: 18, color: D.text },
  missedS: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: D.sub },
  missedBtn: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: D.fuel, justifyContent: 'center' },
  missedBtnT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  gutter: { paddingHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
  h: { fontFamily: F.bold, fontSize: 12.5, letterSpacing: 2, color: D.sub },
  hR: { fontFamily: F.semi, fontSize: 13, color: D.sub },
  strip: { flexDirection: 'row', backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.line, paddingTop: 14, paddingBottom: 10, paddingHorizontal: 6 },
  col: { flex: 1, alignItems: 'center', gap: 8 },
  letter: { fontFamily: F.bold, fontSize: 11.5, color: D.faint },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotTrain: { backgroundColor: D.track },
  dTxt: { fontFamily: F.bold, fontSize: 13.5, color: D.text },
  rest: { width: 4, height: 4, borderRadius: 2, backgroundColor: D.dim },
  todayBar: { width: 14, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  hero: { height: 230, borderRadius: 24, overflow: 'hidden', backgroundColor: D.track, justifyContent: 'space-between' },
  heroTop: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayOf: { fontFamily: F.bold, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.6)' },
  chipT: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.3, color: '#fff' },
  heroT: { fontFamily: F.black, fontSize: 36, lineHeight: 39, letterSpacing: -1.2, color: '#fff' },
  heroM: { fontFamily: F.semi, fontSize: 13.5, color: 'rgba(255,255,255,0.85)', marginTop: 6 },
  muscles: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  mChip: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: D.card, borderWidth: 1, borderColor: D.line },
  mDot: { width: 8, height: 8, borderRadius: 4 },
  mChipT: { fontFamily: F.semi, fontSize: 12.5, color: D.text },
  list: { backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.line, overflow: 'hidden' },
  ex: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingLeft: 12, paddingRight: 16 },
  exPic: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', backgroundColor: D.track },
  exIcon: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  exNum: { position: 'absolute', left: 5, top: 5, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  exNumT: { fontFamily: F.bold, fontSize: 11, color: '#fff' },
  exT: { fontFamily: F.bold, fontSize: 16, letterSpacing: -0.2, color: D.text },
  exS: { fontFamily: F.medium, fontSize: 13, color: D.sub },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 16, borderRadius: 18, backgroundColor: D.card, borderWidth: 1, borderColor: D.line },
  noteT: { flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: D.sub },
  card: { backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.line, padding: 18 },
  phases: { flexDirection: 'row', gap: 8 },
  segs: { flexDirection: 'row', gap: 3 },
  seg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: D.track },
  phase: { fontFamily: F.semi, fontSize: 12.5, color: D.faint, marginTop: 10 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: D.line },
  editT: { fontFamily: F.bold, fontSize: 15, color: D.text },
  editR: { fontFamily: F.bold, fontSize: 14, color: D.fuel },
  sticky: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 12 },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: 28, backgroundColor: '#ffffff' },
  ctaT: { fontFamily: F.bold, fontSize: 16.5, color: '#000' },
});
