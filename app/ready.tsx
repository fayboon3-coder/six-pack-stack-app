import { absDateOf, projection } from '../src/lib/quiz';
import AbsPath from '../src/components/AbsPath';
import Svg, { Path } from 'react-native-svg';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/lib/auth';
import { F } from '../src/lib/theme';
import { Button } from '../src/components/ui';
import { CoachingCard } from '../src/components/Offers';
import { coachingFirst } from '../src/lib/access';
import { pathWeights, plain } from '../src/lib/program';
import LoadingScreen from '../src/components/LoadingScreen';
import { track } from '../src/lib/track';
import { exName } from '../src/lib/workoutMeta';
import { canEditTraining } from '../src/lib/trainingSave';
import { DumbbellIcon, ForkIcon } from '../src/components/icons';

/**
 * "You're in": the first thing after the trial offer, built like the landing page.
 * Now the advanced customization step: "Want your plan tailored exactly to you?" opens
 * /customize (their workouts, moves, weights, meals and takeout). Skipping is one tap and
 * still leaves the full plan below (numbers, first workout, first meals, the 12 weeks).
 */

const L = {
  bg: '#f3f4f8', white: '#ffffff', ink: '#16203b', body: '#3b4664', muted: '#6d7894',
  line: '#e3e6ee', red: '#d0362f', redTint: '#eef1f8', green: '#12804f', greenTint: '#e6f4ec',
};

function Rise({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: any }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 520, delay, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>{children}</Animated.View>;
}


export default function Ready() {
  const { plan, profile, refresh } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const [tries, setTries] = useState(0);
  // No "building your plan" animation any more: they come here after the trial offer, plan already made.
  useEffect(() => { if (plan) track('plan_ready', {}, { once: true }); }, [!!plan]);

  useEffect(() => {
    if (plan || tries > 8) return;
    const t = setTimeout(async () => { await refresh(); setTries((x) => x + 1); }, 1200);
    return () => clearTimeout(t);
  }, [plan, tries, refresh]);

  if (!plan) {
    const slow = !plan && tries > 8;
    return (
      <SafeAreaView edges={[]} style={{ flex: 1, backgroundColor: L.bg }}>
        <LoadingScreen
          title={slow ? 'Almost| there' : 'Building your| plan'}
          sub={slow ? 'This is taking longer than usual. Your plan will be on the Today tab.' : 'Made from your answers. Nothing generic.'}
          steps={['Setting your calories and protein', 'Building your meals', 'Writing your training split', 'Picking your starter stack', 'Mapping your 12 weeks']}
          stepMs={700}
          done={false}
          onFinish={() => {}}
        >
          {slow && <View style={{ marginTop: 24, alignSelf: 'stretch' }}><Button title="Go to Today" onPress={() => router.replace('/')} /></View>}
        </LoadingScreen>
      </SafeAreaView>
    );
  }

  // Free users go to the free-trial offer first (Apple sheet on iPhone, secure checkout on the web).
  const startWeek1 = (where: string) => {
    track('ready_start', { where });
    router.replace('/'); // the trial offer was already shown right before this screen
  };
  const canTrain = canEditTraining(profile);
  const customize = (where: string, tab?: 'train' | 'food') => {
    track('ready_customize', { where, tab: tab || '' });
    router.push({ pathname: '/customize', params: { from: 'ready', ...(tab ? { tab } : {}) } });
  };
  const hot = coachingFirst(profile);
  const abs = absDateOf(plan, (profile as any)?.quiz);
  const first = plan.train.d[0];
  const moves = (first?.x || []).map((e) => exName(e[0], plan)).filter(Boolean);
  const meals = (plan.meals || []).slice(0, 3).map((m) => ({ slot: m.slot, o: m.options[0] })).filter((m) => m.o);
  const out = (plan.eat_out || [])[0];
  const days = plan.train.d.length;
  const phases = [
    { n: 'Start', w: 'Weeks 1–4', t: plain(plan.phase1) || 'Lock in your calories, protein and training. Build the habit.' },
    { n: 'Stack', w: 'Weeks 5–8', t: plain(plan.phase2) || 'Calories adjust to your trend every week. Lifts get heavier.' },
    { n: 'Six-Pack', w: 'Weeks 9–12', t: plain(plan.phase3) || 'The push to see your abs, with your photos side by side.' },
  ];
  const today = (plan.week1 && plan.week1.length ? plan.week1.map(plain) : [
    `Do ${first?.t || 'your first workout'}. Every move has a form video.`,
    `Hit ${plan.protein}g of protein. Your meals add up to it, and you can snap anything else to log it.`,
    `Weigh in tomorrow morning. Your trend and your abs date start there.`,
  ]).slice(0, 3);
  const q: any = (profile as any)?.quiz || {};
  const proj = q.weight ? projection(q) : null;
  const muscle = !abs;
  const showDate = abs || proj?.end12 || '';
  const pw = pathWeights(plan, q);
  const fromW = proj?.w || pw.startW, toW = (Number(q.goal_weight) || pw.goalW);
  const cardW = Math.min(width, 560) - 40;

  return (
    <View style={{ flex: 1, backgroundColor: L.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 170 + insets.bottom }} showsVerticalScrollIndicator={false}>
        {/* Hero: you're in + the abs date graphic */}
        <LinearGradient colors={['#0f1630', '#141c33', '#1a2245']} style={[s.hero, { paddingTop: insets.top + 26 }]}>
          <View style={[s.narrow, { alignItems: 'center' }]}>
            <Rise style={{ alignItems: 'center', gap: 14 }}>
              <View style={s.badge}><Svg width={30} height={30} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
              <Text style={s.kick}>WEEK 1 STARTS TODAY</Text>
              <Text style={s.h1} accessibilityRole="header">You're in, {plan.name}.</Text>
              <Text style={s.lede}>{muscle ? "Here's the 12 weeks we're working through." : "Here's the date we're working toward."}</Text>
            </Rise>
            {!!showDate && (
              <Rise delay={140} style={{ alignSelf: 'stretch', marginTop: 24 }}>
                <AbsPath date={showDate} from={fromW} to={toW} weeks={muscle ? 12 : (proj?.weeks || 12)} muscle={muscle} width={cardW} />
              </Rise>
            )}
            <Rise delay={220} style={[s.stats, { alignSelf: 'stretch' }]}>
              {[[plan.kcal, 'calories a day'], [`${plan.protein}g`, 'protein a day'], [`${days}x`, 'workouts a week']].map(([v, l]) => (
                <View key={l} style={s.stat}><Text style={s.statV}>{v}</Text><Text style={s.statL}>{l}</Text></View>
              ))}
            </Rise>
          </View>
        </LinearGradient>

        <View style={[s.narrow, { gap: 18, marginTop: 22 }]}>
          {/* Make it yours */}
          <Rise delay={260} style={s.mine}>
            <View style={s.tiles}>
              {canTrain && (
                <Pressable accessibilityRole="button" onPress={() => customize('tile', 'train')} style={{ flex: 1 }}>
                  <LinearGradient colors={['#1d2850', '#141c33']} style={s.gTile}>
                    <View style={s.gIco}><DumbbellIcon color="#fff" size={20} /></View>
                    <View style={{ gap: 6 }}>
                      {['4 days a week', 'Push pull legs', 'Bench press'].map((c, k) => <View key={c} style={[s.mini, { marginLeft: k * 8 }]}><Text style={s.miniT}>✓ {c}</Text></View>)}
                    </View>
                    <View><Text style={s.tileT}>Training</Text><Text style={s.tileS}>Your split, your moves</Text></View>
                  </LinearGradient>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" onPress={() => customize('tile', 'food')} style={{ flex: 1 }}>
                <LinearGradient colors={['#e2463d', '#b8261f']} style={s.gTile}>
                  <View style={[s.gIco, { backgroundColor: 'rgba(255,255,255,0.18)' }]}><ForkIcon color="#fff" size={20} /></View>
                  <View style={{ gap: 6 }}>
                    {['Chipotle bowl', 'Eggs and toast', 'No pork'].map((c, k) => <View key={c} style={[s.mini, { marginLeft: k * 8 }]}><Text style={[s.miniT, { color: '#b8261f' }]}>✓ {c}</Text></View>)}
                  </View>
                  <View><Text style={s.tileT}>Food</Text><Text style={s.tileS}>Your meals, your takeout</Text></View>
                </LinearGradient>
              </Pressable>
            </View>
            <View style={{ gap: 8, paddingHorizontal: 4 }}>
              <View style={s.timeChip}><Text style={s.timeChipT}>⏱  About 2 minutes</Text></View>
              <Text style={s.h2}>Make the plan fit your life.</Text>
              <Text style={s.body}>Tell me the workouts you already do and the food you already eat. I rebuild the plan around them. Same abs date, a plan you'll actually stick to.</Text>
            </View>
          </Rise>

          {/* Today */}
          <Rise delay={320} style={s.todayCard}>
            <Text style={[s.kicker, { color: '#ff8a82' }]}>Do these 3 things today</Text>
            <View style={{ gap: 14, marginTop: 6 }}>
              {today.map((t, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                  <View style={s.todayN}><Text style={s.todayNT}>{i + 1}</Text></View>
                  <Text style={s.todayT}>{t}</Text>
                </View>
              ))}
            </View>
          </Rise>

          {/* First workout + meals, side by side on wide screens */}
          <View style={[{ gap: 18 }, wide && { flexDirection: 'row' }]}>
            <Rise delay={360} style={[s.card, wide && { flex: 1 }]}>
              <View style={s.cardHead}><View style={[s.cardIco, { backgroundColor: L.ink }]}><DumbbellIcon color="#fff" size={16} /></View><Text style={s.kicker}>Your first workout</Text></View>
              <Text style={s.h3}>{first?.t || 'Day 1'}</Text>
              <Text style={s.meta}>{moves.length} exercises · about {Math.max(35, moves.length * 7)} min · form video on every move</Text>
              <View style={{ gap: 8, marginTop: 8 }}>
                {moves.slice(0, 4).map((m, i) => (
                  <View key={m + i} style={s.moveRow}><Text style={s.moveN}>{i + 1}</Text><Text style={s.moveT} numberOfLines={1}>{m}</Text></View>
                ))}
                {moves.length > 4 && <Text style={s.more}>+ {moves.length - 4} more</Text>}
              </View>
            </Rise>
            {meals.length > 0 && (
              <Rise delay={400} style={[s.card, wide && { flex: 1 }]}>
                <View style={s.cardHead}><View style={[s.cardIco, { backgroundColor: L.red }]}><ForkIcon color="#fff" size={16} /></View><Text style={s.kicker}>Your starter meals</Text></View>
                <Text style={s.h3}>{plan.kcal} cal · {plan.protein}g protein</Text>
                <View style={{ marginTop: 4 }}>
                  {meals.map((m, k) => (
                    <View key={m.slot} style={[s.mealRow, k === meals.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={{ flex: 1, minWidth: 0 }}><Text style={s.mealSlot}>{m.slot.toUpperCase()}</Text><Text style={s.mealT} numberOfLines={2}>{m.o.name}</Text></View>
                      <Text style={s.mealK}>{m.o.kcal} cal</Text>
                    </View>
                  ))}
                </View>
                {!!out && <View style={s.outRow}><Text style={s.outK}>EATING OUT</Text><Text style={s.outT} numberOfLines={2}>{out.where}: {out.order}</Text></View>}
              </Rise>
            )}
          </View>

          <View style={{ gap: 10, marginTop: 6 }}>
            <Text style={s.kicker}>{hot ? 'You said you want to start now' : 'Want me to do it with you?'}</Text>
            <CoachingCard />
          </View>
        </View>
      </ScrollView>

      <View style={[s.sticky, { paddingBottom: 12 + insets.bottom }]}>
        <View style={[s.narrow, { gap: 6 }]}>
          <Pressable accessibilityRole="button" onPress={() => customize('sticky')} style={({ pressed }) => [s.cta, pressed && { transform: [{ scale: 0.985 }] }]}>
            <Text style={s.ctaT}>Make it mine  →</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => startWeek1('sticky_skip')} hitSlop={6} style={{ alignSelf: 'center', paddingVertical: 6 }}>
            <Text style={s.skip}>Start week 1 with this plan</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  narrow: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20 },
  hero: { paddingBottom: 26, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#22b46f', alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: 'rgba(47,209,127,0.25)' },
  kick: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.8, color: '#7ff0b5' },
  h1: { fontFamily: F.black, fontSize: 38, lineHeight: 42, color: '#fff', letterSpacing: -1.2, textAlign: 'center' },
  lede: { fontFamily: F.semi, fontSize: 17, lineHeight: 24, color: '#c7cde0', textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 10, marginTop: 16 },
  stat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 18, paddingVertical: 14, alignItems: 'center', gap: 3 },
  statV: { fontFamily: F.black, fontSize: 22, color: '#fff', letterSpacing: -0.4 },
  statL: { fontFamily: F.semi, fontSize: 11.5, color: '#9aa3bd' },
  mine: { backgroundColor: L.white, borderRadius: 28, padding: 12, paddingBottom: 20, gap: 16, shadowColor: L.ink, shadowOpacity: 0.1, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 4 },
  tiles: { flexDirection: 'row', gap: 10 },
  gTile: { height: 196, borderRadius: 20, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  gIco: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  mini: { alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  miniT: { fontFamily: F.xbold, fontSize: 11, color: '#141c33' },
  tileT: { fontFamily: F.black, fontSize: 19, color: '#fff' },
  tileS: { fontFamily: F.semi, fontSize: 12.5, color: '#dfe3ee' },
  timeChip: { alignSelf: 'flex-start', backgroundColor: L.greenTint, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  timeChipT: { fontFamily: F.xbold, fontSize: 12, color: L.green },
  h2: { fontFamily: F.black, fontSize: 26, lineHeight: 30, color: L.ink, letterSpacing: -0.6 },
  h3: { fontFamily: F.black, fontSize: 21, lineHeight: 26, color: L.ink, letterSpacing: -0.4 },
  body: { fontFamily: F.medium, fontSize: 15.5, lineHeight: 23, color: L.body },
  todayCard: { backgroundColor: L.ink, borderRadius: 26, padding: 22, gap: 6 },
  card: { backgroundColor: L.white, borderRadius: 26, padding: 20, gap: 4, shadowColor: L.ink, shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 2 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  cardIco: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: L.red },
  meta: { fontFamily: F.semi, fontSize: 13.5, color: L.muted },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 12, backgroundColor: L.bg, borderRadius: 14 },
  moveN: { width: 26, height: 26, borderRadius: 13, backgroundColor: L.ink, color: '#fff', textAlign: 'center', lineHeight: 26, fontFamily: F.black, fontSize: 13, overflow: 'hidden' },
  moveT: { flex: 1, fontFamily: F.bold, fontSize: 16, color: L.ink },
  more: { fontFamily: F.bold, fontSize: 14, color: L.muted, paddingLeft: 4 },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: L.line },
  mealSlot: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: L.muted },
  mealT: { fontFamily: F.bold, fontSize: 16, color: L.ink, marginTop: 2 },
  mealK: { fontFamily: F.bold, fontSize: 13, color: L.body },
  outRow: { marginTop: 10, backgroundColor: L.greenTint, borderRadius: 14, padding: 12, gap: 3 },
  outK: { fontFamily: F.xbold, fontSize: 11, color: L.green, letterSpacing: 1.2 },
  outT: { fontFamily: F.semi, fontSize: 14, color: L.ink, lineHeight: 20 },
  todayN: { width: 28, height: 28, borderRadius: 14, backgroundColor: L.red, alignItems: 'center', justifyContent: 'center' },
  todayNT: { fontFamily: F.black, fontSize: 14, color: '#fff' },
  todayT: { flex: 1, fontFamily: F.semi, fontSize: 16, lineHeight: 23, color: '#fff' },
  cta: { height: 60, borderRadius: 30, backgroundColor: L.red, alignItems: 'center', justifyContent: 'center', shadowColor: L.red, shadowOpacity: 0.4, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  ctaT: { fontFamily: F.black, fontSize: 19, color: '#fff' },
  skip: { fontFamily: F.bold, fontSize: 15, color: L.ink },
  sticky: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, backgroundColor: 'rgba(243,244,248,0.97)', borderTopWidth: 1, borderTopColor: L.line },
});
