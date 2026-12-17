import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MiniRing } from '../../src/components/charts';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAuth } from '../../src/lib/auth';
import CoachPromo from '../../src/components/CoachPromo';
import SetPassword from '../../src/components/SetPassword';
import { C, F } from '../../src/lib/dark';
import NoPlan from '../../src/components/NoPlan';
import RemindersCard from '../../src/components/RemindersCard';
import DaysStacked from '../../src/components/DaysStacked';
import { daysToSunday, PHOTO_WEEKS, weekOf } from '../../src/lib/program';
import { isoDate, loggedDays } from '../../src/lib/logs';
import { getStreak } from '../../src/lib/streak';
import { applyReminders, hasPermission, readPrefs } from '../../src/lib/reminders';
import { isCoached, isFree } from '../../src/lib/access';
import Leaderboard from '../../src/components/Leaderboard';
import { addProtein, num, proteinGoal, readDay, undoProtein } from '../../src/lib/daily';
import { kcalToday } from '../../src/lib/food';
import { afterProtein } from '../../src/lib/reminders';
import HealthCard from '../../src/components/HealthCard';
import { registerPush } from '../../src/lib/push';

import { CREDITS } from '../../src/lib/hd';
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

const LOGO = require('../../assets/logo-b.png');
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** You: Days Stacked, upcoming check-in, nutrition targets, Stack Check, coaching and account. */
export default function You() {
  const { plan, profile, session, signOut, viewAs } = useAuth();
  const router = useRouter();
  const [weekDays, setWeekDays] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [adding, setAdding] = useState(false);
  const [protein, setProtein] = useState(0);
  const [kcal, setKcal] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [bump, setBump] = useState(0);
  const loadFood = useCallback(async () => {
    const d = await readDay(); setProtein(d.protein); setCanUndo(d.adds.length > 0);
    if (plan) setKcal(await kcalToday(plan));
  }, [plan]);
  useFocusEffect(useCallback(() => { loadFood(); }, [loadFood]));
  const addG = async (g: number) => { const d = await addProtein(g); if (plan) afterProtein(d.protein, proteinGoal(plan)).catch(() => {}); await loadFood(); setBump((b) => b + 1); };
  const undoG = async () => { await undoProtein(); await loadFood(); setBump((b) => b + 1); };

  const load = useCallback(async () => {
    if (!session || !plan) return;
    const sunday = new Date(); sunday.setDate(sunday.getDate() - sunday.getDay());
    const rows = await loggedDays(session.user.id, isoDate(sunday));
    setWeekDays([...new Set(rows.map((r: any) => String(r.logged_on || r.day_label)))]);
    getStreak(session.user.id, plan.train.d.length).then((s) => setTotal(s.workouts)).catch(() => {});
  }, [session, plan]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { if (plan && !viewAs) hasPermission().then((ok) => { if (ok) { readPrefs().then((p) => applyReminders(plan, p, { free: isFree(profile) })); registerPush().catch(() => {}); } }); }, [plan?.train.s]);

  if (!plan) return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={st.head}><Text style={st.title} accessibilityRole="header">You</Text></SafeAreaView>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }}>
        {profile?.role === 'coach' && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/coach')} style={st.card2}>
            <View style={{ flex: 1 }}><Text style={st.rowTitle}>Coach dashboard</Text><Text style={st.small}>Your clients and check-ins</Text></View><Chevron />
          </Pressable>
        )}

        <CoachPromo where="you_signed_out" />
        {profile?.role !== 'coach' && <Pressable accessibilityRole="button" onPress={() => router.push('/quiz')} style={st.card2}><View style={{ flex: 1 }}><Text style={st.rowTitle}>Build my free plan</Text><Text style={st.small}>2-minute quiz</Text></View><Chevron /></Pressable>}
        <Pressable accessibilityRole="button" onPress={signOut} style={st.ghost}><Text style={st.ghostT}>Sign out</Text></Pressable>
      </ScrollView>
    </View>
  );
  const week = weekOf(plan.train.s);
  const kcalGoal = num(plan.kcal) || 2000, pg = proteinGoal(plan);
  const toSun = daysToSunday();
  const sunday = new Date(); sunday.setDate(sunday.getDate() + toSun);
  const start = new Date(); start.setDate(start.getDate() - start.getDay() + 1);
  const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + k); return d; });
  const today = new Date().getDate();
  const range = `${days[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${days[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  const stacked = weekDays.length;
  const photo = PHOTO_WEEKS.includes(week);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={st.head}>
        <Text style={st.title} accessibilityRole="header">You</Text>
      </SafeAreaView>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 12 }}>
        {profile?.role === 'coach' && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/coach')} style={st.card2}>
            <View style={{ flex: 1 }}><Text style={st.rowTitle}>Coach dashboard</Text><Text style={st.small}>Your clients and check-ins</Text></View><Chevron />
          </Pressable>
        )}

        <View style={st.me}>
          <View style={st.meAv}><Text style={st.meAvT}>{(profile?.first_name || 'Y').slice(0, 1).toUpperCase()}</Text></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.meName}>{profile?.first_name || 'You'}</Text>
            <Text style={st.small}>Week {Math.min(12, Math.max(1, week))} of 12  ·  {stacked} day{stacked === 1 ? '' : 's'} stacked this week</Text>
          </View>
        </View>
        {isCoached(profile) ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/corner')} style={[st.coachBanner, { backgroundColor: C.navy }]}>
            <Image source={require('../../assets/hero/boon_avatar.jpg')} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: C.red }} />
            <View style={{ flex: 1 }}><Text style={[st.rowTitle, { color: C.onAccent }]}>Your coach</Text><Text style={[st.small, { color: C.onAccent }]}>This week's note and your one thing</Text></View>
            <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
        ) : profile?.role !== 'coach' && (
          <CoachPromo where="you" />
        )}

        {!!session && !viewAs && <SetPassword />}

        <Section title="Upcoming check-ins">
          <View style={st.weekRow}>{days.map((d, k) => <Text key={k} style={st.dow}>{DOW[d.getDay()]}</Text>)}</View>
          <View style={st.weekRow}>{days.map((d, k) => {
            const isSun = d.getDay() === 0;
            return <View key={k} style={[st.dateBox, isSun && { backgroundColor: C.red }]}><Text style={[st.date, d.getDate() === today && !isSun && { color: C.red }, isSun && { color: C.onAccent }]}>{d.getDate()}</Text></View>;
          })}</View>
          <Pressable accessibilityRole="button" onPress={() => router.push('/checkin')} style={st.checkRow}>
            <View style={st.camera}><Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M3 9a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" stroke={C.red} strokeWidth={2} fill="none" strokeLinejoin="round" /><Circle cx={12} cy={13.5} r={3.5} stroke={C.red} strokeWidth={2} fill="none" /></Svg></View>
            <View style={{ flex: 1 }}>
              <Text style={st.rowTitle}>{sunday.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
              <Text style={st.small}>{toSun === 0 ? 'Today' : `In ${toSun} day${toSun > 1 ? 's' : ''}`}{photo ? ' · Photo week' : ''}</Text>
            </View>
            <Chevron />
          </Pressable>
        </Section>

        <HealthCard compact />
        <RemindersCard />
        <Pressable accessibilityRole="button" onPress={signOut} style={st.ghost}><Text style={st.ghostT}>Sign out</Text></Pressable>
        {profile?.role !== 'coach' && <Text accessibilityRole="link" onPress={() => router.push('/delete-account')} style={st.legal}>Delete my account</Text>}
        <Text style={st.credits}>{CREDITS}</Text>
      </ScrollView>
    </View>
  );
}

function Target({ label, value, left, pct, color, onAdd, addLabel }: { label: string; value: string; left: string; pct: number; color: string; onAdd: () => void; addLabel: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <MiniRing pct={pct} color={color} size={50} stroke={5}><Text style={st.ringP}>{Math.round(Math.min(1, Math.max(0, pct)) * 100)}%</Text></MiniRing>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.small, { marginTop: 0 }]} numberOfLines={1}>{label}</Text>
          <Text style={st.num} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[st.small, { marginTop: 0 }]}>{left}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={addLabel} onPress={onAdd} hitSlop={6} style={st.plus}>
          <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth={2.8} strokeLinecap="round" /></Svg>
        </Pressable>
      </View>
    </View>
  );
}

const Chevron = () => <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={C.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;

function Section({ title, children, onPress }: { title: string; children: React.ReactNode; onPress?: () => void }) {
  return (
    <View style={st.card}>
      <View style={st.secHead}>
        <Text style={st.secT}>{title.toUpperCase()}</Text>
        {!!onPress && <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={onPress} style={st.chev}><Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={C.red} strokeWidth={2.8} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></Pressable>}
      </View>
      <View style={{ padding: 18, gap: 14 }}>{children}</View>
    </View>
  );
}

const st = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  meAv: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#1a1d24', borderWidth: 2, borderColor: C.red, alignItems: 'center', justifyContent: 'center' },
  meAvT: { fontFamily: F.black, fontSize: 22, color: C.ink },
  meName: { fontFamily: F.black, fontSize: 22, letterSpacing: -0.5, color: C.ink },
  ringP: { fontFamily: F.xbold, fontSize: 11.5, color: C.ink },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 14, paddingTop: 8, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.bg },
  title: { flex: 1, fontFamily: F.black, fontSize: 34, letterSpacing: -0.6, color: C.ink },
  round: { width: 46, height: 46, borderRadius: 22, borderWidth: 1.5, borderColor: '#d9dde7', alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 22, overflow: 'hidden' },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  secT: { fontFamily: F.bold, fontSize: 13, letterSpacing: 0.8, color: C.ink },
  chev: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#1a1d24', alignItems: 'center', justifyContent: 'center' },
  rowEnd: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  big2: { fontFamily: F.xbold, fontSize: 22, color: C.ink },
  small: { fontFamily: F.medium, fontSize: 14, color: C.ink, marginTop: 2 },
  score: { fontFamily: F.black, fontSize: 42, color: C.ink },
  of: { fontFamily: F.semi, fontSize: 18, color: C.ink },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: '#123322' },
  tipI: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#1f9a63', color: C.onAccent, textAlign: 'center', lineHeight: 22, fontFamily: F.xbold, fontSize: 13, overflow: 'hidden' },
  tipT: { flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.ink },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dow: { flex: 1, textAlign: 'center', fontFamily: F.semi, fontSize: 13, color: C.ink },
  dateBox: { flex: 1, maxWidth: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginHorizontal: 3 },
  date: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  camera: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.redTint, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  num: { fontFamily: F.xbold, fontSize: 26, color: C.ink },
  plus: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: '#1a1d24', marginTop: 10, marginBottom: 6, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  add: { height: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' },
  addT: { fontFamily: F.bold, fontSize: 14, color: C.onAccent },
  undo: { height: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1.5, borderColor: '#262a34', alignItems: 'center', justifyContent: 'center' },
  undoT: { fontFamily: F.bold, fontSize: 13, color: C.ink },
  redCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: C.redTint, borderWidth: 1, borderColor: '#f3c9c6' },
  coachBanner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: C.red },
  card2: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  ghost: { height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: '#262a34', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  ghostT: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  legal: { fontFamily: F.medium, fontSize: 13, color: C.ink, textAlign: 'center', textDecorationLine: 'underline', marginTop: 6 },
  credits: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: C.muted, textAlign: 'center', marginTop: 14, paddingHorizontal: 10 },
});
