import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F } from '../lib/theme';
import { isoDate } from '../lib/logs';

/** The dark, Whoop-style colors used across the app's main screens. */
export const D = {
  bg: '#000000', card: '#0e1015', line: '#191c24', track: '#1a1d24',
  text: '#ffffff', sub: '#9aa0b2', faint: '#5d6377', dim: '#4d5263',
  fuel: '#ff5a4f', train: '#2fd17f', move: '#6a8cff', amber: '#f5c542', green: '#2fd17f',
};

/** Day Score: Fuel (calories + protein), Train (workout or rest) and Move (steps), a third each. */
export function dayScore(p: { kcal: number; kGoal: number; protein: number; pGoal: number; trained: boolean; steps: number; sGoal: number }) {
  const cap = (x: number) => Math.max(0, Math.min(1, x || 0));
  const fuel = 0.5 * cap(p.kcal / p.kGoal) + 0.5 * cap(p.protein / p.pGoal);
  const train = p.trained ? 1 : 0;
  const move = cap(p.steps / p.sGoal);
  return { fuel, train, move, score: Math.round(((fuel + train + move) / 3) * 100) };
}
export const scoreLabel = (s: number) => (s >= 80 ? { t: 'ON PACE', c: D.green } : s >= 50 ? { t: 'ALMOST THERE', c: D.amber } : { t: "LET'S GO", c: D.fuel });

const KEY = (d: string) => `sps:score:${d}`;
/** Saves today's score and returns this week's (Mon–Sun, null = no data) and the streak of 80%+ days. */
async function scoreHistory(today: number) {
  const now = new Date();
  await AsyncStorage.setItem(KEY(isoDate(now)), String(today)).catch(() => {});
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const week: (number | null)[] = [];
  for (let k = 0; k < 7; k++) {
    const d = new Date(monday); d.setDate(monday.getDate() + k);
    if (d > now) { week.push(null); continue; }
    const v = await AsyncStorage.getItem(KEY(isoDate(d))).catch(() => null);
    week.push(v == null ? null : Number(v));
  }
  let streak = today >= 80 ? 1 : 0;
  for (let k = 1; k < 366; k++) {
    const d = new Date(now); d.setDate(now.getDate() - k);
    const v = await AsyncStorage.getItem(KEY(isoDate(d))).catch(() => null);
    if (v == null || Number(v) < 80) break;
    streak++;
  }
  return { week, streak };
}

const Ico = ({ d, size = 20, color = '#fff', w = 2, fill }: { d: string; size?: number; color?: string; w?: number; fill?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={d} stroke={fill ? 'none' : color} fill={fill || 'none'} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);
export const ICONS = {
  home: 'M3.5 11l8.5-7 8.5 7M5.5 9.5V20h13V9.5',
  food: 'M7 3v8a2 2 0 0 0 4 0V3M9 11v10M16 3c-1.5 1-2.5 3-2.5 6s1 4 2.5 4v8',
  train: 'M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11',
  progress: 'M4 19l5-6 4 3 7-9',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  flame: 'M12 22c-4 0-7-2.8-7-6.6 0-3.6 2.8-5.6 3.9-8.8.4 1.9 1.5 3 2.5 3.8.3-2.8 1.7-5 3.6-6.4-.1 2.8 4 5.3 4 10.8 0 3.9-2.9 7.2-7 7.2z',
  chev: 'M9 6l6 6-6 6',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
};

function Dial({ pct, color, label, sub, onPress }: { pct: number; color: string; label: string; sub: string; onPress: () => void }) {
  const R = 36, C = 2 * Math.PI * R;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${Math.round(pct * 100)} percent. ${sub}`} onPress={onPress} style={s.dial}>
      <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={84} height={84} style={StyleSheet.absoluteFill}>
          <Circle cx={42} cy={42} r={R} stroke={D.track} strokeWidth={7} fill="none" />
          {pct > 0 && <Circle cx={42} cy={42} r={R} stroke={color} strokeWidth={7} fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={C * (1 - Math.min(1, pct))} transform="rotate(-90 42 42)" />}
        </Svg>
        <Text style={s.dialN}>{Math.round(pct * 100)}%</Text>
      </View>
      <Text style={s.dialK}>{label}</Text>
      <Text style={s.dialS} numberOfLines={1}>{sub}</Text>
    </Pressable>
  );
}

function Gauge({ score }: { score: number }) {
  const r = 92, cx = 110, cy = 110, L = Math.PI * r, p = Math.max(0, Math.min(100, score)) / 100;
  const a = Math.PI * (1 - p), kx = cx + r * Math.cos(a), ky = cy - r * Math.sin(a);
  const lab = scoreLabel(score);
  return (
    <View style={{ width: 220, height: 124, alignSelf: 'center', marginTop: 4 }}>
      <Svg width={220} height={124}>
        <Defs><SvgGrad id="gg" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={D.fuel} /><Stop offset="0.55" stopColor={D.amber} /><Stop offset="1" stopColor={D.green} /></SvgGrad></Defs>
        <Path d={`M18 110 A92 92 0 0 1 202 110`} stroke={D.track} strokeWidth={14} fill="none" strokeLinecap="round" />
        {p > 0 && <Path d={`M18 110 A92 92 0 0 1 202 110`} stroke="url(#gg)" strokeWidth={14} fill="none" strokeLinecap="round" strokeDasharray={`${L}`} strokeDashoffset={L * (1 - p)} />}
        <Circle cx={kx} cy={ky} r={8.5} fill="#000" stroke="#fff" strokeWidth={3.5} />
      </Svg>
      <View style={s.gN} pointerEvents="none">
        <Text style={s.gNum}>{score}<Text style={s.gPct}>%</Text></Text>
        <Text style={[s.gLab, { color: lab.c }]}>{lab.t}</Text>
      </View>
    </View>
  );
}

export type HomeProps = {
  name: string; avatar: string;
  kcal: number; kGoal: number; protein: number; pGoal: number; steps: number; sGoal: number;
  trained: boolean; restDay: boolean;
  absDay: string; absLong: string; daysLeft: number | null; onPace: boolean | null; weight: number | null; building: boolean;
  workoutName: string; workoutSub: string; workoutDone: boolean; workoutLocked: boolean;
  mealsDone: number; mealsTotal: number;
  coachNote?: string | null; free?: { week: number } | null;
  go: (path: string, ev?: string) => () => void; openWorkout: () => void;
};

export default function HomeWhoop(p: HomeProps) {
  const insets = useSafeAreaInsets();
  const sc = dayScore(p);
  const [hist, setHist] = useState<{ week: (number | null)[]; streak: number }>({ week: [null, null, null, null, null, null, null], streak: 0 });
  useEffect(() => { scoreHistory(sc.score).then(setHist).catch(() => {}); }, [sc.score]);

  const pLeft = Math.max(0, Math.round(p.pGoal - p.protein));
  const sLeft = Math.max(0, Math.round(p.sGoal - p.steps));
  const todo: string[] = [];
  if (!p.trained) todo.push('your workout');
  if (pLeft > 0) todo.push(`${pLeft} g protein`);
  if (sLeft > 0) todo.push(`${sLeft.toLocaleString('en-US')} steps`);
  const nextBtn = !p.trained && !p.workoutLocked ? { t: 'Start workout', on: p.openWorkout } : pLeft > 0 ? { t: 'Log food', on: p.go('/food', 'score_food') } : null;
  const todayIdx = (new Date().getDay() + 6) % 7;

  return (
    <View style={{ flex: 1, backgroundColor: D.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <View style={s.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="You and settings" onPress={p.go('/you')} hitSlop={8} style={s.av}><Text style={s.avT}>{p.avatar}</Text></Pressable>
          <Text style={s.today}>TODAY</Text>
          <View style={s.streak} accessibilityLabel={`${hist.streak} day streak`}><Ico d={ICONS.flame} size={15} fill="#ff7a5c" /><Text style={s.streakT}>{hist.streak}</Text></View>
        </View>

        <View style={s.dials}>
          <Dial pct={sc.fuel} color={D.fuel} label="FUEL" sub={pLeft > 0 ? `${pLeft} g protein left` : 'Protein hit'} onPress={p.go('/food', 'dial_fuel')} />
          <Dial pct={sc.train} color={D.train} label="TRAIN" sub={p.restDay ? 'Rest day' : p.trained ? 'Workout done' : 'Not started'} onPress={p.openWorkout} />
          <Dial pct={sc.move} color={D.move} label="MOVE" sub={`${Math.round(p.steps).toLocaleString('en-US')} steps`} onPress={p.go('/progress', 'dial_move')} />
        </View>

        <View style={[s.card, s.score]}>
          <View style={s.lbl}><Text style={s.lblT}>DAY SCORE</Text></View>
          <Gauge score={sc.score} />
          <View style={s.next}>
            <Text style={s.nextT}>{todo.length ? <>To hit 100%: <Text style={s.nextB}>{todo.join(' and ').replace(/ and (?=.* and )/, ', ')}</Text></> : <Text style={s.nextB}>100%. Today moved you closer.</Text>}</Text>
            {!!nextBtn && <Pressable accessibilityRole="button" onPress={nextBtn.on} style={s.btn}><Text style={s.btnT}>{nextBtn.t}</Text></Pressable>}
          </View>
        </View>

        <Pressable accessibilityRole="button" onPress={p.go('/progress', 'abs_card')} style={[s.card, s.abs]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.lblT}>{p.building ? 'GOAL DAY' : 'ABS DAY'}</Text>
            <Text style={s.absD}>{p.absLong || '—'}</Text>
            <Text style={s.absS} numberOfLines={1}>{[p.daysLeft != null ? `${p.daysLeft} days` : '', p.onPace == null ? '' : p.onPace ? 'on pace' : 'behind pace', p.weight ? `${p.weight} lbs` : ''].filter(Boolean).join(' · ')}</Text>
          </View>
          <View style={s.wk}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, k) => {
              const v = k === todayIdx ? sc.score : hist.week[k];
              const h = v == null ? 34 : Math.max(6, (v / 100) * 34);
              return (
                <View key={k} style={{ alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 12, height: 34, justifyContent: 'flex-end' }}>
                    <View style={{ width: 12, height: h, borderRadius: 4, backgroundColor: k === todayIdx ? D.fuel : v == null ? '#16181f' : '#2a2e39' }} />
                  </View>
                  <Text style={[s.wkL, k === todayIdx && { color: '#fff' }]}>{l}</Text>
                </View>
              );
            })}
          </View>
        </Pressable>

        <Text style={s.sec}>TODAY</Text>
        <View style={[s.card, { marginHorizontal: 14 }]}>
          <Pressable accessibilityRole="button" onPress={p.openWorkout} style={s.row}>
            <View style={[s.ri, { backgroundColor: '#2a1416' }]}><Ico d={p.workoutLocked ? ICONS.lock : ICONS.train} size={18} color="#ff7a5c" /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rT} numberOfLines={1}>{p.workoutName}</Text><Text style={s.rS} numberOfLines={1}>{p.workoutSub}</Text></View>
            {p.workoutDone ? <View style={s.ok}><Ico d={ICONS.check} size={14} color={D.green} w={3} /></View>
              : <View style={s.sm}><Text style={s.smT}>{p.workoutLocked ? 'Unlock' : p.restDay ? 'Preview' : 'Start'}</Text></View>}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={p.go('/food', 'today_meals')} style={[s.row, s.rowB]}>
            <View style={[s.ri, { backgroundColor: '#10261b' }]}><Ico d={ICONS.food} size={18} color={D.green} /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rT}>Meals</Text><Text style={s.rS} numberOfLines={1}>{p.mealsTotal ? `${p.mealsDone} of ${p.mealsTotal} · ` : ''}{Math.round(p.kcal).toLocaleString('en-US')} of {Math.round(p.kGoal).toLocaleString('en-US')} cal</Text></View>
            <View style={s.sm}><Text style={s.smT}>+ Log</Text></View>
          </Pressable>
          {!!p.coachNote && (
            <Pressable accessibilityRole="button" onPress={p.go('/corner', 'corner')} style={[s.row, s.rowB]}>
              <Image source={require('../../assets/hero/boon_avatar.jpg')} style={s.boon} />
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rT}>From Boon</Text><Text style={s.rS} numberOfLines={2}>{p.coachNote}</Text></View>
              <Ico d={ICONS.chev} size={16} color={D.faint} />
            </Pressable>
          )}
          {!!p.free && (
            <Pressable accessibilityRole="button" onPress={p.go('/unlock', 'unlock')} style={[s.row, s.rowB]}>
              <View style={[s.ri, { backgroundColor: '#1a1d24' }]}><Ico d={ICONS.lock} size={17} color="#fff" /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={s.rT}>Free week {Math.min(p.free.week, 2)} of 2</Text><Text style={s.rS} numberOfLines={1}>Weeks 3–12 are where your body changes</Text></View>
              <View style={[s.sm, { backgroundColor: D.fuel }]}><Text style={s.smT}>Unlock</Text></View>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, height: 44 },
  av: { width: 32, height: 32, borderRadius: 16, backgroundColor: D.track, alignItems: 'center', justifyContent: 'center' },
  avT: { fontFamily: F.xbold, fontSize: 13, color: '#c9cdd8' },
  today: { fontFamily: F.xbold, fontSize: 13, letterSpacing: 1.6, color: '#fff' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 32, justifyContent: 'flex-end' },
  streakT: { fontFamily: F.xbold, fontSize: 14, color: '#fff' },
  dials: { flexDirection: 'row', marginTop: 14, marginHorizontal: 12 },
  dial: { flex: 1, alignItems: 'center' },
  dialN: { fontFamily: F.xbold, fontSize: 20, color: '#fff', letterSpacing: -0.6 },
  dialK: { fontFamily: F.xbold, fontSize: 10.5, letterSpacing: 1.7, color: D.sub, marginTop: 9 },
  dialS: { fontFamily: F.semi, fontSize: 11.5, color: D.faint, marginTop: 2 },
  card: { backgroundColor: D.card, borderWidth: 1, borderColor: D.line, borderRadius: 24 },
  score: { marginHorizontal: 14, marginTop: 18, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  lbl: { flexDirection: 'row', justifyContent: 'space-between' },
  lblT: { fontFamily: F.xbold, fontSize: 10.5, letterSpacing: 1.7, color: D.sub },
  gN: { position: 'absolute', left: 0, right: 0, top: 50, alignItems: 'center' },
  gNum: { fontFamily: F.xbold, fontSize: 50, lineHeight: 54, color: '#fff', letterSpacing: -2.4 },
  gPct: { fontSize: 20, color: D.sub, letterSpacing: 0 },
  gLab: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.8, marginTop: 2 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: D.line },
  nextT: { flex: 1, fontFamily: F.semi, fontSize: 13, lineHeight: 18, color: D.sub },
  nextB: { fontFamily: F.bold, color: '#fff' },
  btn: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  btnT: { fontFamily: F.xbold, fontSize: 13, color: '#000' },
  abs: { marginHorizontal: 14, marginTop: 10, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  absD: { fontFamily: F.xbold, fontSize: 21, color: '#fff', letterSpacing: -0.4, marginTop: 4 },
  absS: { fontFamily: F.bold, fontSize: 12.5, color: D.green, marginTop: 2 },
  wk: { flexDirection: 'row', gap: 5 },
  wkL: { fontFamily: F.bold, fontSize: 9.5, color: D.dim },
  sec: { fontFamily: F.xbold, fontSize: 10.5, letterSpacing: 1.7, color: D.sub, marginTop: 16, marginBottom: 8, marginHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  rowB: { borderTopWidth: 1, borderTopColor: D.line },
  ri: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rT: { fontFamily: F.xbold, fontSize: 14.5, color: '#fff' },
  rS: { fontFamily: F.semi, fontSize: 12, color: '#7d8396', marginTop: 1 },
  ok: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#123322', alignItems: 'center', justifyContent: 'center' },
  sm: { backgroundColor: D.track, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  smT: { fontFamily: F.xbold, fontSize: 12.5, color: '#fff' },
  boon: { width: 36, height: 36, borderRadius: 18 },
});
