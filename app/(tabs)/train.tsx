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
import { phaseOf, todayIndex, weekOf } from '../../src/lib/program';
import { dayMeta } from '../../src/lib/workoutMeta';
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

  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <View style={[st.top, { paddingTop: insets.top + 10 }]}>
        <Text style={st.title} accessibilityRole="header">Train</Text>
        <View style={st.weekPill}><Text style={st.weekPillT}>Week {week}<Text style={{ color: D.sub }}> / 12</Text></Text></View>
      </View>
      <MotionScroll contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* The week, at a glance */}
        <Reveal style={[st.gutter, { marginTop: 6 }]}>
          <View style={st.strip}>
            {order.map((dow) => {
              const k = days.findIndex((x) => x.t.trim().slice(0, 3).toLowerCase() === SHORT[dow].toLowerCase());
              const train = k >= 0 && dows.includes(dow);
              const isDone = train && done.has(days[k].t);
              const today = dow === todayDow;
              let dot: React.ReactNode;
              if (isDone) dot = <View style={[st.dot, { backgroundColor: D.train }]}><Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#000" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>;
              else if (train) dot = <View style={[st.dot, st.dotTrain, today && st.dotToday]}><Text style={[st.dTxt, today && { color: '#000' }]}>{k + 1}</Text></View>;
              else if (dow === 0) dot = <View style={[st.dot, today && st.dotRing]}><Svg width={15} height={15} viewBox="0 0 24 24"><Rect x={3} y={7} width={18} height={13} rx={2.5} stroke={D.faint} strokeWidth={2.2} fill="none" /><Circle cx={12} cy={13.5} r={3.2} stroke={D.faint} strokeWidth={2.2} fill="none" /></Svg></View>;
              else dot = <View style={[st.dot, today && st.dotRing]}><View style={st.rest} /></View>;
              return (
                <Press key={dow} disabled={!train && dow !== 0} onPress={() => (train ? open(k) : router.push('/checkin'))}
                  accessibilityRole={train || dow === 0 ? 'button' : undefined}
                  accessibilityLabel={`${SHORT[dow]}: ${train ? `${metas[k].type}${isDone ? ', done' : ''}` : dow === 0 ? 'check-in day' : 'rest day'}`} style={st.col}>
                  <Text style={[st.letter, today && { color: D.text }]}>{LETTER[dow]}</Text>
                  {dot}
                </Press>
              );
            })}
          </View>
        </Reveal>

        {missed >= 0 && (!isToday || doneToday || missed !== index) && (
          <Reveal style={[st.gutter, { marginTop: 18 }]}>
            <Press accessibilityRole="button" onPress={() => open(missed)} scale={0.985} style={st.missed}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={st.missedK}>MISSED {SHORT[dowOf(days[missed].t)].toUpperCase()}</Text>
                <Text style={st.missedT}>{metas[missed].type}</Text>
                <Text style={st.missedS}>Do it today. Your week stays on track.</Text>
              </View>
              <View style={st.missedBtn}><Text style={st.missedBtnT}>Do it now</Text></View>
            </Press>
          </Reveal>
        )}

        {/* Today */}
        <View style={[st.gutter, st.head]}>
          <Text style={st.h} accessibilityRole="header">{isToday ? 'TODAY' : `UP NEXT · ${FULL[dowOf(days[index].t)].toUpperCase()}`}</Text>
          <Text style={st.hR}>Day {index + 1} of {days.length}</Text>
        </View>
        <Reveal style={st.gutter}>
          {locked ? <LockedWeek week={week} onUnlock={() => router.push('/unlock')} /> : (
            <Press accessibilityRole="button" accessibilityLabel={`${m.type}, ${m.items.length} exercises`} onPress={() => open(index)} scale={0.985} style={st.hero}>
              <View style={st.heroPic}>
                <Drift source={heroPhoto(m.muscles[0], plan.train.cfg?.equip)} hd={workoutHD(m.muscles[0], plan.train.cfg?.equip)} style={StyleSheet.absoluteFill} />
                <LinearGradient colors={['rgba(14,16,21,0)', 'rgba(14,16,21,0.35)', 'rgba(14,16,21,1)']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
                <View style={st.heroTop}>
                  <View style={[st.chip, doneToday && { backgroundColor: D.train }]}>
                    {isToday && !doneToday && <Ping color={D.fuel} size={6} />}
                    <Text style={[st.chipT, doneToday && { color: '#000' }]}>{doneToday ? 'DONE TODAY' : isToday ? 'TODAY' : 'NEXT'}</Text>
                  </View>
                </View>
                <View style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
                  <Text style={st.heroT}>{m.type}</Text>
                  <View style={st.muscles}>
                    {m.muscles.slice(0, 4).map((x) => <View key={x} style={st.mChip}><Text style={st.mChipT}>{x}</Text></View>)}
                  </View>
                </View>
              </View>
              <View style={st.stats}>
                <Stat v={String(m.items.length)} l="Exercises" />
                <View style={st.statLine} />
                <Stat v={`${m.minutes}`} l="Minutes" />
                <View style={st.statLine} />
                <Stat v={equip ? EQUIP[equip].replace('No equipment', 'Body') : 'Gym'} l="Where" />
              </View>
              <View style={st.note}>
                <Image source={LOGO} style={{ width: 24, height: 24, borderRadius: 6 }} accessibilityIgnoresInvertColors />
                <Text style={st.noteT}><Text style={{ fontFamily: F.bold, color: D.text }}>Boon: </Text>{boonNote(week)}</Text>
              </View>
              <View style={st.cta}>
                {!doneToday && isToday && <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M7 4.5v15l12.5-7.5z" fill="#000" /></Svg>}
                <Text style={st.ctaT}>{doneToday ? 'See today’s workout' : isToday ? 'Start workout' : 'Preview workout'}</Text>
              </View>
            </Press>
          )}
        </Reveal>

        {/* This week */}
        <View style={[st.gutter, st.head]}>
          <Text style={st.h} accessibilityRole="header">THIS WEEK</Text>
          <Text style={st.hR}><Text style={{ color: D.train }}>{doneN}</Text> of {days.length} done</Text>
        </View>
        <View style={[st.gutter, { gap: 10 }]}>
          {days.map((d, k) => ({ d, k })).filter(({ k }) => locked || k !== index).map(({ d, k }, j) => {
            const isDone = done.has(d.t);
            const mm = metas[k];
            return (
              <Reveal key={k} delay={j * 60}>
                <Press onPress={() => open(k)} accessibilityRole="button" accessibilityLabel={`Day ${k + 1}, ${mm.type}${isDone ? ', done' : ''}`} style={st.day}>
                  <View style={st.dayPic}>
                    <Pic source={heroPhoto(mm.muscles[0], equip)} hd={workoutHD(mm.muscles[0], equip)} w={360} style={[st.fill, isDone && { opacity: 0.45 }]} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={st.dayK}>{FULL[dowOf(d.t)].toUpperCase()}</Text>
                    <Text style={st.dayT} numberOfLines={1}>{mm.type}</Text>
                    <Text style={st.dayS} numberOfLines={1}>{mm.items.length} exercises · {mm.minutes} min</Text>
                  </View>
                  {isDone
                    ? <View style={st.doneDot}><Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#000" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
                    : <Arrow />}
                </Press>
              </Reveal>
            );
          })}
        </View>

        {/* The 12 weeks */}
        <View style={[st.gutter, st.head]}>
          <Text style={st.h} accessibilityRole="header">YOUR 12 WEEKS</Text>
          <Text style={st.hR}>{phaseName} phase</Text>
        </View>
        <Reveal style={st.gutter}>
          <View style={st.card}>
            <View style={st.phases}>
              {['Start', 'Stack', 'Six-Pack'].map((name, k) => {
                const n = k + 1;
                return (
                  <View key={name} style={{ flex: 1 }}>
                    <View style={st.segs}>
                      {[1, 2, 3, 4].map((w) => {
                        const on = n < phase.n || (n === phase.n && w < inPhase);
                        const now = n === phase.n && w === inPhase;
                        return <View key={w} style={[st.seg, on && { backgroundColor: D.train }, now && { backgroundColor: D.text }]} />;
                      })}
                    </View>
                    <Text style={[st.phase, n === phase.n && { color: D.text, fontFamily: F.bold }]}>{name}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </Reveal>

        <View style={[st.gutter, { gap: 10, marginTop: 10 }]}>
          {canEditTraining(profile) && (
            <Reveal delay={100}>
              <CustomizeCard dark tab="train" done={!!(plan.train.cfg?.prefer?.length || Object.keys(plan.train.cfg?.lifts || {}).length)} />
            </Reveal>
          )}
          {canEditTraining(profile) && (
            <Reveal delay={120}>
              <Press accessibilityRole="button" onPress={() => router.push('/training')} style={st.edit}>
                <View style={{ flex: 1, gap: 3 }}><Text style={st.editT}>Change split, days or equipment</Text><Text style={st.dayS}>Your plan rebuilds in seconds.</Text></View>
                <Text style={st.editR}>Edit</Text>
              </Press>
            </Reveal>
          )}
          <View style={{ marginTop: 6 }}>
            <CoachCard dark where="training" title="Stuck on a lift? I'll fix it."
              body="Coached clients send me their week every Sunday. I read it myself and change one thing at a time, so you never stall for long." />
          </View>
        </View>
      </MotionScroll>
    </View>
  );
}

const Stat = ({ v, l }: { v: string; l: string }) => (
  <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
    <Text style={st.statV}>{v}</Text>
    <Text style={st.statL}>{l}</Text>
  </View>
);

const Arrow = () => <Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M9 5.5l6.5 6.5L9 18.5" stroke={D.faint} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14, backgroundColor: D.bg },
  title: { fontFamily: F.black, fontSize: 32, letterSpacing: -1.2, color: D.text },
  weekPill: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: D.card, borderWidth: 1, borderColor: D.line, justifyContent: 'center' },
  weekPillT: { fontFamily: F.bold, fontSize: 13.5, color: D.text },
  missed: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: D.card, borderWidth: 1, borderColor: 'rgba(255,90,79,0.45)' },
  missedK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: D.fuel },
  missedT: { fontFamily: F.black, fontSize: 18, color: D.text },
  missedS: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: D.sub },
  missedBtn: { height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: D.fuel, justifyContent: 'center' },
  missedBtnT: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  gutter: { paddingHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 30, marginBottom: 12 },
  h: { fontFamily: F.bold, fontSize: 12.5, letterSpacing: 2, color: D.sub },
  hR: { fontFamily: F.semi, fontSize: 13, color: D.sub },
  hero: { borderRadius: 26, overflow: 'hidden', backgroundColor: D.card, borderWidth: 1, borderColor: D.line },
  heroPic: { height: 290, backgroundColor: D.track, justifyContent: 'space-between' },
  heroTop: { padding: 16, flexDirection: 'row' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 11, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.6)' },
  chipT: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.3, color: '#fff' },
  heroT: { fontFamily: F.black, fontSize: 38, lineHeight: 41, letterSpacing: -1.3, color: '#fff' },
  muscles: { flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' },
  mChip: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', justifyContent: 'center' },
  mChipT: { fontFamily: F.semi, fontSize: 11.5, color: '#fff' },
  stats: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginTop: 14, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: D.line },
  statV: { fontFamily: F.black, fontSize: 20, color: D.text, letterSpacing: -0.4 },
  statL: { fontFamily: F.semi, fontSize: 11, letterSpacing: 0.6, color: D.faint, textTransform: 'uppercase' },
  statLine: { width: 1, height: 28, backgroundColor: D.line },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingHorizontal: 20, paddingTop: 16 },
  noteT: { flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: D.sub },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 27, backgroundColor: '#ffffff', margin: 20, marginTop: 18 },
  ctaT: { fontFamily: F.bold, fontSize: 16.5, color: '#000' },
  strip: { flexDirection: 'row', backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.line, paddingVertical: 14, paddingHorizontal: 6 },
  col: { flex: 1, alignItems: 'center', gap: 8 },
  letter: { fontFamily: F.bold, fontSize: 11.5, color: D.faint },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dotTrain: { backgroundColor: D.track },
  dotToday: { backgroundColor: '#ffffff' },
  dotRing: { borderWidth: 1.5, borderColor: D.text },
  dTxt: { fontFamily: F.bold, fontSize: 13, color: D.text },
  rest: { width: 4, height: 4, borderRadius: 2, backgroundColor: D.dim },
  day: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 18, borderRadius: 22, backgroundColor: D.card, borderWidth: 1, borderColor: D.line },
  dayPic: { width: 72, height: 72, borderRadius: 16, overflow: 'hidden', backgroundColor: D.track },
  doneDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: D.train, alignItems: 'center', justifyContent: 'center' },
  dayK: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1.2, color: D.faint },
  dayT: { fontFamily: F.xbold, fontSize: 17, letterSpacing: -0.3, color: D.text },
  dayS: { fontFamily: F.medium, fontSize: 12.5, color: D.sub },
  card: { backgroundColor: D.card, borderRadius: 22, borderWidth: 1, borderColor: D.line, padding: 18 },
  phases: { flexDirection: 'row', gap: 8 },
  segs: { flexDirection: 'row', gap: 3 },
  seg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: D.track },
  phase: { fontFamily: F.semi, fontSize: 12.5, color: D.faint, marginTop: 10 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: D.line },
  editT: { fontFamily: F.bold, fontSize: 15, color: D.text },
  editR: { fontFamily: F.bold, fontSize: 14, color: D.fuel },
});
