import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Circle, Path } from 'react-native-svg';
import { supabase } from '../src/lib/supabase';
import { C, F } from '../src/lib/theme';
import { GOALS, projection, Quiz, savePendingQuiz, targets } from '../src/lib/quiz';
import { LinearGradient } from 'expo-linear-gradient';
import { QUICK_START } from '../src/data/foods';
import { kitTag } from '../src/lib/kit';
import { PRIVACY_URL, TERMS_URL } from '../src/lib/access';
import { hasGoal, quizFromHandoff, readHandoff } from '../src/lib/handoff';
import { useAuth } from '../src/lib/auth';
import { captureLead, readLead } from '../src/lib/lead';
import { track } from '../src/lib/track';
import { DEFAULT_DAYS, defaultCfg } from '../src/lib/training';
import { goBack } from '../src/lib/nav';
import { AFTER_TRIAL_KEY } from '../src/lib/afterTrial';

const LOGO = require('../assets/logo-b.png');

/* Same look as the Stack Score: navy-led, red only for the main button, one line icon per question. */
const N = { navy: '#141c33', tint: '#eef1f8', line: '#d7dbe6', mute: '#4a5470', soft: '#8a92a8', bg: '#f3f4f8', green: '#1f9d5f', greenBg: '#e9f7f0' };

const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICON = {
  target: `${circ(12, 12, 9)}${circ(12, 12, 5)}${circ(12, 12, 1)}`,
  flame: 'M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-3.4 2.6-5.4 3.6-8.4.4 1.8 1.4 2.9 2.4 3.6.3-2.6 1.6-4.7 3.4-6.1-.1 2.6 3.6 5 3.6 10.1 0 3.6-2.6 6.9-6.5 6.9z',
  dumbbell: 'M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11',
  recomp: 'M7 17V7M4 10l3-3 3 3M17 7v10M14 14l3 3 3-3',
  level: 'M6 19v-4M12 19v-9M18 19V5',
  body: `${circ(12, 6, 2.6)}M6 21v-1.5a6 6 0 0 1 12 0V21`,
  walk: `${circ(13.5, 4.5, 1.8)}M9 21l2.6-6.2 2.6 2.2v4M10.2 11.5l1.6-4 3 1.6 1.6 3M11.8 7.5L8.3 9.6v3`,
  chair: 'M7 3.5v9h10M7 12.5V20M17 12.5V20M7 16.5h10',
  steps: 'M8 3.5c1.6 0 2.4 1.6 2.4 3.6S9.6 11.5 8 11.5 5.6 10 5.6 8 6.4 3.5 8 3.5zM6 14.5h4M16 8.5c1.6 0 2.4 1.6 2.4 3.6s-.8 4.4-2.4 4.4-2.4-1.5-2.4-3.5.8-4.5 2.4-4.5zM14 19.5h4',
  hardhat: 'M3.5 17.5h17v2h-17zM5.5 17.5a6.5 6.5 0 0 1 13 0M10 11V6.5h4V11',
  home: 'M3.5 11l8.5-7 8.5 7M5.5 9.5V20h13V9.5M9.5 20v-5.5h5V20',
  calendar: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5zM3.5 10h17M8 3v4M16 3v4',
  shield: 'M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6zM12 9v6M9 12h6',
  scale: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 9.5a4 4 0 0 1 7 0M12 9.5l1.4-1.8',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  mail: 'M4.5 6h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 7l8 6 8-6',
};
type IconK = keyof typeof ICON;
const Ico = ({ k, size = 22, color = N.navy, w = 1.8 }: { k: IconK; size?: number; color?: string; w?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={ICON[k]} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
);

type Opt = { v: string; t: string; s?: string; icon?: IconK };
const GOAL_OPTS: Opt[] = [
  { v: GOALS[1], t: 'See my abs', s: 'Lose the fat covering them', icon: 'flame' },
  { v: GOALS[2], t: 'Build muscle', s: 'Add size and strength, stay lean', icon: 'dumbbell' },
  { v: GOALS[0], t: 'Both at once', s: 'Lose fat and build muscle together', icon: 'recomp' },
];
const ACTIVITY: Opt[] = [
  { v: 'Mostly sitting', t: 'Mostly sitting', s: 'Desk job, under 5,000 steps', icon: 'chair' },
  { v: 'On my feet some', t: 'On my feet some', s: 'Walk around, 5,000 to 8,000 steps', icon: 'walk' },
  { v: 'On my feet most of the day', t: 'On my feet all day', s: 'Retail, nursing, teaching', icon: 'steps' },
  { v: 'Physical job', t: 'Physical job', s: 'Construction, warehouse, trades', icon: 'hardhat' },
];
const EXPERIENCE: Opt[] = [
  { v: 'Never lifted', t: 'Brand new', s: 'Never followed a real program' },
  { v: 'Under 1 year', t: 'Under a year', s: 'Know the basics, still learning form' },
  { v: '1–3 years', t: '1 to 3 years', s: 'Consistent, but progress has slowed' },
  { v: '3+ years', t: '3+ years', s: 'Solid strength, chasing the last few %' },
];
const PLACE: Opt[] = [
  { v: 'Gym', t: 'Gym', s: 'Machines, barbells, dumbbells', icon: 'dumbbell' },
  { v: 'Home with dumbbells', t: 'Home with dumbbells', s: 'A set of dumbbells and a bench', icon: 'home' },
  { v: 'Home, no equipment', t: 'Home, no equipment', s: 'Bodyweight only', icon: 'body' },
];
const INJURIES = ['Lower back', 'Knees', 'Shoulders', 'Wrists / elbows', 'Hips', 'Other'];
// Only what changes the plan. Coming from the Stack Score: 4 screens (goal, training and experience are known).
// Food, restaurants and coaching interest are asked after the plan is saved (Plan tab → Edit foods).
const STEP_IDS = ['goal', 'experience', 'contact', 'body', 'week', 'injuries', 'loading', 'account'] as const;
type StepId = typeof STEP_IDS[number];
const ASKED = STEP_IDS.indexOf('loading');
const LABEL: Record<string, string> = { goal: 'Your goal', experience: 'Experience', contact: 'Your plan', body: 'Your body', week: 'Your week', injuries: 'Train around' };

type Q2 = Quiz & { activity?: string; injuries?: string[]; steps_goal?: string };
// The email is what matters; a first name is nice to have but never required (the Stack Score makes it optional).
const validContact = (_name: string, email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());

/** The saved lead, read synchronously on the web (AsyncStorage keeps it in localStorage under the same key). */
function leadNow(): { first_name?: string; email?: string } | null {
  if (Platform.OS !== 'web') return null;
  try { return JSON.parse(window.localStorage.getItem('sps:lead') || 'null'); } catch { return null; }
}

const EMPTY: Q2 = {
  goal: '', sex: '', age: '28', height_ft: '', height_in: '', weight: '', goal_weight: '', where_train: '', days: '4 days',
  experience: '', tried: [], likes: [], foods: [...QUICK_START], custom_foods: [], spots: [], monthly_spend: '', eat_out: '', struggle: '', start_timing: '', ready_to_invest: '',
  first_name: '', email: '', activity: '', injuries: [], steps_goal: '8,000',
};

export default function QuizScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ src?: string; name?: string; email?: string }>();
  // Came from the Stack Score on this browser: goal, training, stack and name are already known.
  const [fromScore] = useState(() => hasGoal(readHandoff()));
  const [a, setA] = useState<Q2>(() => {
    const pre = quizFromHandoff(readHandoff()); // includes the email they gave on the Stack Score
    const l = leadNow(); // or the email they gave on the app's own email screen, read right away on the web
    const lead = l && validContact(l.first_name || '', l.email || '') ? { first_name: pre.first_name || l.first_name || '', email: l.email || '' } : {};
    return { ...EMPTY, ...pre, ...lead };
  });
  const [known] = useState(() => ({ goal: fromScore, experience: fromScore && !!a.experience }));
  // Name and email already known (Stack Score, the email screen or a link): no "where should I send your plan" step.
  // Stack Score people already gave their email there, so they never see this screen.
  const [hasContact, setHasContact] = useState(() => { const l = leadNow(); return validContact('', a.email) || (!!l && validContact('', l.email || '')); });
  const asked = STEP_IDS.slice(0, ASKED).filter((s) => !(known as any)[s] && !(s === 'contact' && hasContact)) as StepId[];
  const [i, setI] = useState(() => STEP_IDS.indexOf(asked[0]));
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const step: StepId = STEP_IDS[i];

  useEffect(() => {
    if (params.name || params.email) {
      setA((x) => ({ ...x, first_name: params.name || x.first_name, email: params.email || x.email }));
      if (validContact(params.name || '', params.email || '')) setHasContact(true);
      return;
    }
    readLead().then((l) => {
      if (!l) return;
      setA((x) => ({ ...x, first_name: x.first_name || l.first_name, email: x.email || l.email }));
      if (validContact(l.first_name, l.email)) setHasContact(true);
    });
  }, [params.name, params.email]);
  useEffect(() => {
    if (params.src) { setA((x) => ({ ...x, src: String(params.src).slice(0, 80) })); return; }
    Linking.getInitialURL().then((u) => {
      const src = u ? Linking.parse(u).queryParams?.src : undefined;
      if (src) setA((x) => ({ ...x, src: String(src).slice(0, 80) }));
    }).catch(() => {});
  }, [params.src]);
  useEffect(() => {
    if (step === asked[0]) track('quiz_start', { src: a.src || null, from_score: fromScore }, { once: true });
    track('quiz_step', { step, n: asked.indexOf(step) + 1 }, { once: true });
  }, [i]);

  // Email turned out to be known while they're on the email step: move on to the next question.
  useEffect(() => { if (hasContact && step === 'contact') next(); }, [hasContact, step]);

  const set = (k: keyof Q2, v: any) => { setErr(''); setA((x) => ({ ...x, [k]: v })); };
  const go = (to: StepId) => { setErr(''); setI(STEP_IDS.indexOf(to)); };
  const nextWith = (t: string) => { setNote(t); next(); };
  // The next question still to ask, by position (safe even if the current step stopped being asked, e.g. the email became known).
  const next = () => { const at = STEP_IDS.indexOf(step); go(asked.find((s) => STEP_IDS.indexOf(s) > at) || 'loading'); };
  const back = () => {
    setErr(''); setNote('');
    if (step === 'account') return go(asked[asked.length - 1]);
    const at = STEP_IDS.indexOf(step);
    const prev = asked.filter((s) => STEP_IDS.indexOf(s) < at).pop();
    if (!prev) goBack(router, '/welcome'); else go(prev);
  };

  if (step === 'loading') return <Loading onDone={() => go('account')} />;
  if (step === 'account') return <SaveYourPlan a={a} set={set} onBack={back} onDone={async () => {
    track('quiz_done', { foods: (a.foods || []).length });
    // Straight to the offer; after it (paid or "Not now") they land on "You're in" (/ready).
    await AsyncStorage.setItem(AFTER_TRIAL_KEY, 'ready').catch(() => {});
    router.replace('/trial');
  }} />;

  const n = asked.indexOf(step) + 1, total = asked.length;
  let body: React.ReactNode = null;
  let cta: React.ReactNode = <Cta title="Continue" onPress={next} />;
  const need = (ok: any) => () => (ok ? next() : setErr('Pick one to continue.'));

  if (step === 'goal') {
    body = <><QHead icon="target" q="What do you want most right now?" sub="This sets your abs date, your calories and your training. You can switch later." />
      <Options opts={GOAL_OPTS} value={a.goal} onPick={(v) => set('goal', v)} /></>;
    cta = <Cta title="Continue" onPress={need(a.goal)} />;
  } else if (step === 'experience') {
    body = <><QHead icon="level" q="How long have you been lifting?" sub="Picks your exercises and how hard the first weeks hit." />
      <Options opts={EXPERIENCE} value={a.experience} onPick={(v) => set('experience', v)} /></>;
    cta = <Cta title="Continue" onPress={need(a.experience)} />;
  } else if (step === 'contact') {
    body = <><QHead icon="mail" q="Where should I send your plan?" sub="Your plan is saved to this email, so you can open it on any device." />
      <View style={{ gap: 12 }}>
        <TextInput accessibilityLabel="First name (optional)" value={a.first_name} onChangeText={(v) => set('first_name', v)} placeholder="First name (optional)" placeholderTextColor={C.muted} style={sp.input} autoComplete="given-name" textContentType="givenName" returnKeyType="next" />
        <TextInput accessibilityLabel="Email" value={a.email} onChangeText={(v) => set('email', v)} placeholder="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholderTextColor={C.muted} style={sp.input} autoComplete="email" textContentType="emailAddress" />
      </View>
      <Text style={st.fine}>I'll email you tips and offers. Unsubscribe anytime. No spam, and I never sell your email.</Text></>;
    cta = <Cta title="Continue" onPress={() => {
      const name = a.first_name.trim(), email = a.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr('Enter a valid email.');
      set('email', email);
      // They're a lead now, even if they stop before the end (starts the app nurture emails in Kit).
      captureLead({ first_name: name, email, want: 'plan', src: a.src }).catch(() => {});
      track('quiz_contact', {}, { once: true });
      next();
    }} />;
  } else if (step === 'body') {
    body = <BodyStep a={a} set={set} />;
    cta = <Cta title="Next" onPress={() => {
      if (!a.sex) return setErr('Pick male or female.');
      const ft = Number(a.height_ft), inch = Number(a.height_in || 0);
      if (!ft || ft < 4 || ft > 7 || inch < 0 || inch > 11) return setErr('Enter your height.');
      const w = Number(a.weight), g = Number(a.goal_weight || a.weight);
      if (!w || w < 80 || w > 450) return setErr('Enter your weight.');
      if (a.goal !== GOALS[2] && g > w) return setErr('For losing fat, your goal weight should be at or below your weight now.');
      if (!a.goal_weight) set('goal_weight', a.weight);
      const t = targets({ ...a, goal_weight: a.goal_weight || a.weight });
      nextWith(`${ft}′${inch}″, ${w}${a.goal !== GOALS[2] && g < w ? ` → ${g}` : ''} lbs. ${t.kcal.toLocaleString('en-US')} calories and ${t.protein} g protein a day.`);
    }} />;
  } else if (step === 'week') {
    const d = parseInt(a.days, 10) || 4;
    body = <><QHead icon="dumbbell" q="Your week" sub="Every workout uses only what you have, on days you can stick to." />
      <SecT t="Where you train" />
      <Tiles cols={3} opts={PLACE.map((o) => ({ ...o, t: o.v === 'Home with dumbbells' ? 'Home + dumbbells' : o.v === 'Home, no equipment' ? 'No equipment' : o.t, s: undefined }))} value={a.where_train} onPick={(v) => set('where_train', v)} />
      <SecT t="Workouts a week" />
      <Pills opts={['3', '4', '5', '6']} value={String(d)} onPick={(v) => set('days', `${v} days`)} />
      <Text style={[st.hint, { marginTop: 6, fontSize: 13 }]}>About 50 minutes each.{fromScore ? ' From your Stack Score.' : ''}</Text>
      <SecT t="Outside the gym" />
      <Tiles cols={2} opts={ACTIVITY} value={a.activity || ''} onPick={(v) => set('activity', v)} /></>;
    cta = <Cta title="Next" onPress={() => {
      if (!a.where_train) return setErr('Pick where you train.');
      if (!a.activity) return setErr('Pick how much you move outside the gym.');
      const cfg = defaultCfg({ days: a.days, experience: a.experience });
      set('split', cfg.split); set('train_days', DEFAULT_DAYS[d]);
      const where = a.where_train === 'Gym' ? 'gym' : 'home';
      nextWith(`${d} ${where} workouts a week, about 50 minutes each.`);
    }} />;
  } else if (step === 'injuries') {
    const cur = a.injuries || [];
    body = <><QHead icon="shield" q="Anything I should train around?" sub="Tap any that bug you. I'll swap the exercises." />
      <View style={st.grid3}>
        {INJURIES.map((o) => {
          const on = cur.includes(o);
          return (
            <Pressable key={o} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set('injuries', on ? cur.filter((x) => x !== o) : [...cur, o])}
              style={[st.tile3, on && st.on]}>
              <Text style={st.tileT}>{o === 'Wrists / elbows' ? 'Wrists' : o}</Text>
            </Pressable>
          );
        })}
      </View>
      {!cur.length && <Pressable accessibilityRole="button" onPress={() => { set('injuries', []); next(); }} style={({ pressed }) => [st.nothing, { opacity: pressed ? 0.9 : 1 }]}>
        <Ico k="check" size={18} color="#fff" w={3} /><Text style={st.nothingT}>Nothing, build my plan</Text></Pressable>}
      <Text style={st.fine}>Medical condition or prescription meds? Check with your doctor before starting.</Text></>;
    cta = cur.length ? <Cta title="Build my plan" onPress={next} /> : null;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={st.top}>
          <BackBtn onPress={back} />
          <View style={{ flex: 1, gap: 8 }} accessibilityLabel={`Question ${n} of ${total}`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>{Array.from({ length: total }, (_, k) => <View key={k} style={[st.seg, k < n && { backgroundColor: N.navy }]} />)}</View>
              <Text style={st.metaT}>{n} of {total}</Text>
            </View>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, maxWidth: 620, width: '100%', alignSelf: 'center', gap: 10 }} keyboardShouldPersistTaps="handled">
          {(step === 'body' || step === 'week' || step === 'injuries') && <AbsBar a={a} />}
          {(step === 'body' && fromScore && n === 1) ? <NoteLine t={`${a.first_name ? a.first_name + ', your' : 'Your'} goal${a.weight ? ', weight' : ''} and training are in. ${total} quick taps.`} />
            : !!note && step !== 'body' && <NoteLine t={note} />}
          <View style={st.card}>
            {body}
            {!!err && <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text>}
          </View>
        </ScrollView>
        {!!cta && <View style={st.bottom}>{cta}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ---------- pieces ---------- */

export function BackBtn({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} hitSlop={8} style={st.back}>
      <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={N.navy} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </Pressable>
  );
}

const Cta = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.cta, { opacity: pressed ? 0.9 : 1 }]}>
    <Text style={st.ctaT}>{title}  →</Text>
  </Pressable>
);

/** The question with its navy icon tile, like the Stack Score. */
const QHead = ({ icon, q, sub }: { icon: IconK; q: string; sub?: string }) => (
  <View style={st.qhead}>
    <View style={st.qico}><Ico k={icon} size={24} color="#fff" /></View>
    <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
      <Text style={st.q} accessibilityRole="header">{q}</Text>
      {!!sub && <Text style={st.sub}>{sub}</Text>}
    </View>
  </View>
);
const Sub = ({ icon, t }: { icon: IconK; t: string }) => (
  <View style={st.subRow}><View style={st.subIco}><Ico k={icon} size={17} /></View><Text style={st.subT}>{t}</Text></View>
);

const Check = ({ on }: { on: boolean }) => (
  <View style={[st.dot, on && st.dotOn]}>{on && <Ico k="check" size={13} color="#fff" w={3.2} />}</View>
);

function Options({ opts, value, onPick }: { opts: Opt[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={{ gap: 10 }}>
      {opts.map((o) => {
        const on = value === o.v;
        return (
          <Pressable key={o.v} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onPick(o.v)} style={[st.opt, on && st.on]}>
            {!!o.icon && <View style={[st.oico, on && { backgroundColor: N.navy }]}><Ico k={o.icon} size={21} color={on ? '#fff' : N.navy} /></View>}
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <Text style={st.optT}>{o.t}</Text>
              {!!o.s && <Text style={st.optS}>{o.s}</Text>}
            </View>
            <Check on={on} />
          </Pressable>
        );
      })}
    </View>
  );
}

function Pills({ opts, value, onPick }: { opts: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {opts.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onPick(o)} style={[st.pill, on && st.pillOn]}>
            <Text style={[st.pillT, on && { color: '#fff' }]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Toggle({ opts, value, onPick }: { opts: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={st.toggle}>
      {opts.map((o) => {
        const on = o === value;
        return (
          <Pressable key={o} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onPick(o)} style={[st.togBtn, on && { backgroundColor: N.navy }]}>
            <Text style={[st.togT, on && { color: '#fff' }]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Field({ value, onChange, unit, ph, label }: { value: string; onChange: (v: string) => void; unit: string; ph: string; label: string }) {
  return (
    <View style={st.field}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={(t) => onChange(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad"
        placeholder={ph} placeholderTextColor={N.soft} style={st.fieldIn} maxLength={5} />
      <Text style={st.unit}>{unit}</Text>
    </View>
  );
}

/** Their Abs Day, on top of every question, the same bar as the Stack Score. */
function AbsBar({ a }: { a: Q2 }) {
  const p = a.weight ? projection({ weight: a.weight, goal_weight: a.goal_weight || a.weight, goal: a.goal, abs_weeks: a.abs_weeks, abs_goal: a.abs_goal }) : null;
  const lose = p && !p.build && p.w > p.g;
  return (
    <View style={st.abs} accessibilityLabel={p ? `Your ${lose ? 'Abs Day' : 'goal day'}: ${lose ? p.goalDate : p.end12}` : 'Your Abs Day'}>
      <View style={st.absL}><Ico k="calendar" size={17} color="#fff" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.absK}>{p && !lose ? 'YOUR GOAL DAY' : 'YOUR ABS DAY'}</Text>
        <Text style={st.absD} numberOfLines={1}>{p ? (lose ? p.goalDate : p.end12) : 'Set your goal weight'}</Text>
      </View>
      {!!p && <View style={{ alignItems: 'flex-end' }}><Text style={st.absW}>{lose ? p.weeks : 12}</Text><Text style={st.absWl}>weeks</Text></View>}
    </View>
  );
}
const NoteLine = ({ t }: { t: string }) => (
  <View style={st.noteL}><Ico k="check" size={15} color={N.green} w={3} /><Text style={st.noteT}>{t}</Text></View>
);
const SecT = ({ t }: { t: string }) => <Text style={st.secT}>{t.toUpperCase()}</Text>;

/** Big tap tiles, 2 or 3 across. */
function Tiles({ opts, value, onPick, cols }: { opts: Opt[]; value: string; onPick: (v: string) => void; cols: 2 | 3 }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {opts.map((o) => {
        const on = value === o.v;
        return (
          <Pressable key={o.v} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onPick(o.v)}
            style={[st.tl, { width: cols === 3 ? '31.5%' : '48.5%' }, on && st.on]}>
            {!!o.icon && <Ico k={o.icon} size={22} color={N.navy} />}
            <Text style={st.tlT}>{o.t}</Text>
            {!!o.s && <Text style={st.tlS} numberOfLines={2}>{o.s}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A ruler you drag like a scale (or tap − / +). Value is in the base unit (inches or lbs). */
function Ruler({ value, onChange, min, max, label, fmt, unit, major = 5 }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string; fmt: (v: number) => string; unit?: string; major?: number }) {
  const PX = 10;
  const [w, setW] = useState(240);
  const start = useRef(value), cur = useRef(value);
  cur.current = value;
  const clamp = (v: number) => Math.max(min, Math.min(max, Math.round(v)));
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = cur.current; },
    onPanResponderMove: (_, g) => { const v = clamp(start.current - g.dx / PX); if (v !== cur.current) onChange(v); },
  })).current;
  const lo = Math.floor(value - w / 2 / PX) - 1, hi = Math.ceil(value + w / 2 / PX) + 1;
  const ticks: React.ReactNode[] = [];
  for (let v = lo; v <= hi; v++) {
    if (v < min || v > max) continue;
    const x = w / 2 + (v - value) * PX, maj = v % major === 0;
    ticks.push(<View key={v} style={{ position: 'absolute', left: x - (maj ? 1 : 0.75), top: 0, width: maj ? 2 : 1.5, height: maj ? 22 : 13, backgroundColor: maj ? N.navy : '#9aa1b5', borderRadius: 1 }} />);
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={st.rv} accessibilityLiveRegion="polite">{fmt(value)}{!!unit && <Text style={st.rvU}> {unit}</Text>}</Text>
      <View style={st.rb} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...pan.panHandlers}
        accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: fmt(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(clamp(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}>
        {ticks}
        <View style={st.rn} pointerEvents="none" />
      </View>
      <View style={{ gap: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`More ${label}`} onPress={() => onChange(clamp(value + 1))} style={st.pm}><Text style={st.pmT}>+</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Less ${label}`} onPress={() => onChange(clamp(value - 1))} style={st.pm}><Text style={st.pmT}>−</Text></Pressable>
      </View>
    </View>
  );
}

/** Sex, height, weight and goal weight on one screen: everything the calorie number needs. Weight comes in from the Stack Score. */
function BodyStep({ a, set }: { a: Q2; set: (k: keyof Q2, v: any) => void }) {
  const [metric, setMetric] = useState(false);
  const [editW, setEditW] = useState(!a.weight);
  const [fromScore] = useState(!!a.weight);
  const h = (Number(a.height_ft) || 0) * 12 + (Number(a.height_in) || 0);
  const H = h >= 48 ? h : 70;
  const setH = (v: number) => { set('height_ft', String(Math.floor(v / 12))); set('height_in', String(v % 12)); };
  useEffect(() => { if (!a.height_ft) setH(70); }, []);
  const W = Number(a.weight) || 180;
  useEffect(() => { if (!a.weight) set('weight', '180'); }, []);
  const build = a.goal === GOALS[2];
  const G = Number(a.goal_weight) || (build ? W : W - 10);
  useEffect(() => { if (!a.goal_weight) set('goal_weight', String(build ? W : W - 10)); }, []);
  const lb = (v: number) => (metric ? String(Math.round(v / 2.2046)) : String(v));
  const hFmt = (v: number) => (metric ? `${Math.round(v * 2.54)}` : `${Math.floor(v / 12)}′${v % 12}″`);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}><Text style={st.q} accessibilityRole="header">Your body</Text><Text style={[st.sub, { marginTop: 2, fontSize: 14 }]}>Sets your calories and protein.</Text></View>
        <Toggle opts={['US', 'Metric']} value={metric ? 'Metric' : 'US'} onPick={(v) => setMetric(v === 'Metric')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        {['Male', 'Female'].map((x) => {
          const on = a.sex === x;
          return (
            <Pressable key={x} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set('sex', x)} style={[st.sexT, on && st.on]}>
              <Text style={st.sexI}>{x === 'Male' ? '♂' : '♀'}</Text><Text style={[st.tlT, { fontSize: 16 }]}>{x}</Text>
            </Pressable>
          );
        })}
      </View>
      <SecT t="Height" />
      <Ruler value={H} onChange={setH} min={54} max={84} label="Height" fmt={hFmt} unit={metric ? 'cm' : undefined} major={12} />
      <SecT t="Weight" />
      {!editW ? (
        <View style={st.fill}>
          <Text style={st.fillS}>{fromScore ? 'From your Stack Score' : 'Your weight'}</Text>
          <Text style={st.fillV}>{lb(W)} {metric ? 'kg' : 'lbs'}</Text>
          <Pressable accessibilityRole="button" onPress={() => setEditW(true)} hitSlop={8}><Text style={st.fillE}>Edit</Text></Pressable>
        </View>
      ) : <Ruler value={W} onChange={(v) => set('weight', String(v))} min={90} max={400} label="Weight" fmt={lb} unit={metric ? 'kg' : 'lbs'} />}
      <SecT t={build ? 'Goal weight (stay about the same)' : 'Goal weight'} />
      <Ruler value={G} onChange={(v) => set('goal_weight', String(v))} min={90} max={400} label="Goal weight" fmt={lb} unit={metric ? 'kg' : 'lbs'} />
    </>
  );
}


/** Creating your plan: a ring fills while each part ticks off, then it moves on by itself. */
function Loading({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(0);
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true })).start();
    const t = setInterval(() => setPct((p) => Math.min(100, p + 2)), 70);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (pct >= 100) { const t = setTimeout(onDone, 500); return () => clearTimeout(t); } }, [pct]);
  const labels = ['Setting your calories and protein', 'Building meals from food you like', 'Picking workouts for your gym', 'Working out your abs date'];
  const R = 86, L = 2 * Math.PI * R;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.bg, alignItems: 'center', paddingHorizontal: 24, paddingTop: 70 }}>
      <View style={{ width: 200, height: 200, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 100, borderWidth: 2, borderColor: C.navy,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }] }]} />
        <Svg width={200} height={200} style={StyleSheet.absoluteFill}>
          <Circle cx={100} cy={100} r={R} stroke="#e8eaf0" strokeWidth={10} fill="none" />
          <Circle cx={100} cy={100} r={R} stroke={C.navy} strokeWidth={10} fill="none" strokeLinecap="round" strokeDasharray={`${L}`} strokeDashoffset={L - (L * pct) / 100} transform="rotate(-90 100 100)" />
        </Svg>
        <Animated.Image source={LOGO} style={{ width: 58, height: 58, marginBottom: 6 }} accessibilityIgnoresInvertColors />
        <Text style={{ fontFamily: F.black, fontSize: 24, color: C.ink }}>{pct}%</Text>
      </View>
      <Text style={[st.q, { textAlign: 'center', marginTop: 40, fontSize: 28 }]}>Creating your plan</Text>
      <Text style={[st.sub, { textAlign: 'center', marginTop: 8, marginBottom: 28 }]}>Built around your body, your foods and your week.</Text>
      <View style={{ alignSelf: 'stretch', gap: 14 }}>
        {labels.map((l, k) => {
          const done = pct >= (k + 1) * 25, active = !done && pct >= k * 25;
          return (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[st.stepDot, done && { backgroundColor: N.green, borderColor: N.green }, active && { borderColor: N.navy }]}>
                {done && <Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke={C.onAccent} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>}
              </View>
              <Text style={{ fontFamily: F.semi, fontSize: 16, color: done || active ? C.ink : C.muted }}>{l}</Text>
            </View>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

/** Apple and Google sign-in show only once they're switched on in Supabase and wired for iPhone (EXPO_PUBLIC_OAUTH=1). */
const OAUTH = process.env.EXPO_PUBLIC_OAUTH === '1';


/**
 * One screen after the plan is built: their real numbers up top, then a password to save it.
 * Name and email are usually known already (Stack Score or the email screen), so it's often just one field.
 */
/** A long random password nobody types. They can set their own later (You tab), or reset it from the sign-in screen. */
function randomPassword() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const n = 32, out: string[] = [];
  const g: any = (globalThis as any).crypto;
  const buf = new Uint32Array(n);
  if (g?.getRandomValues) g.getRandomValues(buf); else for (let k = 0; k < n; k++) buf[k] = Math.floor(Math.random() * 2 ** 32) ^ (Date.now() * (k + 7));
  for (let k = 0; k < n; k++) out.push(abc[buf[k] % abc.length]);
  return out.join('');
}

function SaveYourPlan({ a, set, onBack, onDone }: { a: Q2; set: (k: keyof Q2, v: any) => void; onBack: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [existing, setExisting] = useState(false);
  const known = useRef(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email.trim())).current;
  const [editing, setEditing] = useState(!known);
  const { profile } = useAuth();
  const router = useRouter();
  const t = targets(a);
  const p = projection(a);
  const days = parseInt(a.days, 10) || 4;
  const name = a.first_name.trim().split(' ')[0];
  const line = p.build ? `12 weeks of training built to add muscle` : p.w > p.g ? `Your abs date: ${p.goalDate}` : `12 weeks built to lean out and show your abs`;
  useEffect(() => { track('account_view', { known }, { once: true }); }, []);
  // Name and email already known (from the Stack Score): save the plan with no screen at all.
  const [auto, setAuto] = useState(known);
  useEffect(() => { if (known) submit().finally(() => setAuto(false)); }, []);
  const oauth = async (provider: 'apple' | 'google') => {
    setNote('');
    const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/app/` : Linking.createURL('/');
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) setNote(`${provider === 'apple' ? 'Apple' : 'Google'} sign-in isn't switched on yet. Use a password for now.`);
  };
  const submit = async () => {
    setErr(''); setNote('');
    if (profile?.role === 'coach') return router.replace('/');
    const email = a.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEditing(true); return setErr('Enter a valid email.'); }
    setBusy(true);
    const q: Q2 = { ...a, email, first_name: a.first_name.trim(), done_at: new Date().toISOString() };
    await savePendingQuiz(q);
    // No password step: the account is made with a long random password and stays signed in on this device.
    // They can set their own password later from the You tab, or use "Forgot password" on another device.
    const res = await supabase.auth.signUp({ email, password: randomPassword(), options: { data: { first_name: q.first_name } } });
    if (res.error) {
      setBusy(false);
      const m = res.error.message.toLowerCase();
      if (m.includes('already')) { setExisting(true); return setErr('You already have an account with this email. Log in to see your plan.'); }
      return setErr(res.error.message);
    }
    kitTag(email, q.first_name, ['app-quiz-done', 'app-free', 'src-app'], {
      quiz_goal: q.goal, quiz_budget: q.ready_to_invest, quiz_where_train: q.where_train, app_tier: 'free', current_weight: q.weight, lead_source: q.src ? `app:${q.src}` : 'app',
    });
    AsyncStorage.setItem('sps:needs-password', '1').catch(() => {});
    setBusy(false);
    if (!res.data.session) return setNote('Check your email to confirm your account, then log in. Your plan will be waiting.');
    onDone();
  };
  if (auto && !err && !note) return <View style={{ flex: 1, backgroundColor: N.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={N.navy} /></View>;
  return (
    <View style={{ flex: 1, backgroundColor: N.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={[N.navy, N.navy]} style={sp.hero}>
            <SafeAreaView edges={['top']}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={10} style={sp.back}>
                <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke="#fff" strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
              </Pressable>
              <View style={sp.pill}><View style={sp.dot} /><Text style={sp.pillT}>YOUR PLAN IS READY</Text></View>
              <Text style={sp.h}>{name ? `${name}, your 12-week plan is built.` : 'Your 12-week plan is built.'}</Text>
              <Text style={sp.line}>{line}</Text>
              <View style={sp.stats}>
                <View style={sp.stat}><Text style={sp.statV}>{t.kcal.toLocaleString('en-US')}</Text><Text style={sp.statL}>CALORIES</Text></View>
                <View style={sp.stat}><Text style={sp.statV}>{t.protein}g</Text><Text style={sp.statL}>PROTEIN</Text></View>
                <View style={sp.stat}><Text style={sp.statV}>{days}x</Text><Text style={sp.statL}>WORKOUTS</Text></View>
              </View>
            </SafeAreaView>
          </LinearGradient>

          <View style={sp.sheet}>
            <Text style={sp.title}>Save your plan and start</Text>
            <Text style={sp.sub}>Your plan is saved to this email. No password needed.</Text>

            {OAUTH && (
              <View style={{ gap: 10 }}>
                <Pressable accessibilityRole="button" onPress={() => oauth('apple')} style={[sp.social, { backgroundColor: '#000' }]}><Text style={[sp.socialT, { color: '#fff' }]}> Continue with Apple</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => oauth('google')} style={sp.social}><Text style={sp.socialT}>Continue with Google</Text></Pressable>
                <View style={st.or}><View style={st.orLine} /><Text style={st.orT}>or</Text><View style={st.orLine} /></View>
              </View>
            )}

            {editing ? (
              <>
                <TextInput accessibilityLabel="First name (optional)" value={a.first_name} onChangeText={(v) => set('first_name', v)} placeholder="First name (optional)" placeholderTextColor={C.muted} style={sp.input} autoComplete="given-name" textContentType="givenName" />
                <TextInput accessibilityLabel="Email" value={a.email} onChangeText={(v) => set('email', v)} placeholder="Email" autoCapitalize="none" keyboardType="email-address" placeholderTextColor={C.muted} style={sp.input} autoComplete="email" textContentType="emailAddress" />
              </>
            ) : (
              <View style={sp.who}>
                <View style={sp.whoAv}><Text style={sp.whoAvT}>{(name || '?').charAt(0).toUpperCase()}</Text></View>
                <View style={{ flex: 1, minWidth: 0 }}><Text style={sp.whoN} numberOfLines={1}>{a.first_name}</Text><Text style={sp.whoE} numberOfLines={1}>{a.email}</Text></View>
                <Pressable accessibilityRole="button" onPress={() => setEditing(true)} hitSlop={8}><Text style={sp.change}>Change</Text></Pressable>
              </View>
            )}

            {!!err && <Text style={st.err} accessibilityLiveRegion="polite">{err}</Text>}
            {!!note && <Text style={[st.err, { color: C.green }]} accessibilityLiveRegion="polite">{note}</Text>}
            {existing && <Pressable accessibilityRole="button" onPress={() => router.push('/sign-in')} style={st.ghost}><Text style={st.ghostT}>Log in</Text></Pressable>}
          </View>
        </ScrollView>
        <View style={sp.bottom}>
          <Pressable accessibilityRole="button" onPress={submit} disabled={busy} style={[sp.cta, { opacity: busy ? 0.6 : 1 }]}>
            <Text style={sp.ctaT}>{busy ? 'Saving your plan…' : 'Start my plan  →'}</Text>
          </Pressable>
          <Text style={sp.fine}>By continuing you agree to the{' '}
            <Text accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} style={{ textDecorationLine: 'underline' }}>Terms</Text> and{' '}
            <Text accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ textDecorationLine: 'underline' }}>Privacy Policy</Text>.</Text>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const sp = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  back: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#1c2542', alignItems: 'center', justifyContent: 'center', marginTop: 8, marginBottom: 18 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', backgroundColor: '#1c2542', borderWidth: 1, borderColor: '#2a3456', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2fd17f' },
  pillT: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.4, color: '#7ff0b5' },
  h: { fontFamily: F.black, fontSize: 30, lineHeight: 34, color: '#fff', letterSpacing: -0.5, marginTop: 14 },
  line: { fontFamily: F.semi, fontSize: 15, color: '#c7cde0', marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 20 },
  stat: { flex: 1, backgroundColor: '#1c2542', borderWidth: 1, borderColor: '#2a3456', borderRadius: 16, paddingVertical: 12, alignItems: 'center', gap: 2 },
  statV: { fontFamily: F.black, fontSize: 22, color: '#fff' },
  statL: { fontFamily: F.xbold, fontSize: 10, letterSpacing: 1.2, color: '#9aa3bd' },
  sheet: { marginTop: -26, marginHorizontal: 12, backgroundColor: '#fff', borderRadius: 24, padding: 18, gap: 12, borderWidth: 1, borderColor: C.line, shadowColor: '#141c33', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  title: { fontFamily: F.black, fontSize: 22, color: C.ink },
  sub: { fontFamily: F.medium, fontSize: 14, color: C.muted, marginTop: -6, marginBottom: 2 },
  social: { height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: '#d5d9e3', alignItems: 'center', justifyContent: 'center' },
  socialT: { fontFamily: F.bold, fontSize: 17, color: C.ink },
  input: { height: 56, borderRadius: 14, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line, color: C.ink, fontFamily: F.semi, fontSize: 17, paddingHorizontal: 16, outlineWidth: 0 } as any,
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.line },
  whoAv: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  whoAvT: { fontFamily: F.black, fontSize: 16, color: '#fff' },
  whoN: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  whoE: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  change: { fontFamily: F.bold, fontSize: 14, color: N.navy },
  pwWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.navy, overflow: 'hidden' },
  showBtn: { position: 'absolute', right: 14, height: 56, justifyContent: 'center' },
  showT: { fontFamily: F.bold, fontSize: 14, color: C.navy },
  meter: { height: 4, borderRadius: 2, backgroundColor: '#e8eaf0', overflow: 'hidden', marginTop: -4 },
  meterBar: { height: 4, width: '0%', backgroundColor: C.red },
  hint: { fontFamily: F.semi, fontSize: 13, color: C.muted, marginTop: -6 },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 4 },
  saveT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  saveS: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  bottom: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 18, backgroundColor: N.bg, borderTopWidth: 1, borderTopColor: C.line },
  cta: { height: 58, borderRadius: 14, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', shadowColor: C.red, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  ctaT: { fontFamily: F.black, fontSize: 18, color: '#fff' },
  fine: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: C.muted, textAlign: 'center', marginTop: 10 },
});


export const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8, maxWidth: 620, width: '100%', alignSelf: 'center' },
  back: { width: 42, height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row' },
  metaT: { fontFamily: F.semi, fontSize: 13, color: N.mute },
  barBg: { height: 6, borderRadius: 3, backgroundColor: '#e6e8ef', overflow: 'hidden' },
  barFg: { height: 6, borderRadius: 3, backgroundColor: N.navy },
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#e6e8ef', padding: 18, shadowColor: N.navy, shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  qhead: { flexDirection: 'row', gap: 14, alignItems: 'flex-start', marginBottom: 20 },
  qico: { width: 48, height: 48, borderRadius: 14, backgroundColor: N.navy, alignItems: 'center', justifyContent: 'center' },
  q: { fontFamily: F.black, fontSize: 26, lineHeight: 30, color: N.navy, letterSpacing: -0.5 },
  sub: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: N.mute },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  subIco: { width: 30, height: 30, borderRadius: 9, backgroundColor: N.tint, alignItems: 'center', justifyContent: 'center' },
  subT: { fontFamily: F.xbold, fontSize: 16, color: N.navy },
  small: { fontFamily: F.semi, fontSize: 13, color: N.mute },
  divider: { height: 1, backgroundColor: '#e6e8ef', marginVertical: 18 },
  hint: { fontFamily: F.medium, fontSize: 14, color: N.mute, marginTop: 10 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff' },
  on: { backgroundColor: N.tint, borderColor: N.navy },
  oico: { width: 40, height: 40, borderRadius: 12, backgroundColor: N.tint, alignItems: 'center', justifyContent: 'center' },
  optT: { fontFamily: F.bold, fontSize: 17, color: N.navy },
  optS: { fontFamily: F.medium, fontSize: 13.5, color: N.mute },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: N.line, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: N.navy, borderColor: N.navy },
  pill: { flex: 1, height: 52, borderRadius: 999, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pillOn: { backgroundColor: N.navy, borderColor: N.navy },
  pillT: { fontFamily: F.bold, fontSize: 17, color: N.navy },
  unitsRow: { alignItems: 'flex-end', marginTop: -6, marginBottom: 14 },
  toggle: { flexDirection: 'row', padding: 3, borderRadius: 12, borderWidth: 1, borderColor: N.line, backgroundColor: N.bg, width: 170 },
  togBtn: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  togT: { fontFamily: F.bold, fontSize: 14, color: N.navy },
  field: { height: 54, borderRadius: 12, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  fieldIn: { flex: 1, fontFamily: F.semi, fontSize: 19, color: N.navy, minWidth: 0, outlineWidth: 0 } as any,
  unit: { fontFamily: F.semi, fontSize: 15, color: N.mute },
  goodNote: { marginTop: 16, padding: 12, borderRadius: 12, backgroundColor: N.greenBg, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  goodT: { flex: 1, fontFamily: F.medium, fontSize: 14.5, lineHeight: 20, color: N.navy },
  fromScore: { flexDirection: 'row', gap: 12, backgroundColor: N.greenBg, borderRadius: 14, padding: 12, marginBottom: 18, alignItems: 'flex-start' },
  fsIco: { width: 28, height: 28, borderRadius: 14, backgroundColor: N.green, alignItems: 'center', justifyContent: 'center' },
  fromScoreT: { fontFamily: F.black, fontSize: 15, color: '#13633d' },
  fromScoreS: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: N.navy },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, height: 54, borderRadius: 14, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  tileT: { fontFamily: F.bold, fontSize: 15.5, color: N.navy },
  or: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 22 },
  orLine: { flex: 1, height: 1, backgroundColor: C.line },
  orT: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  ghost: { height: 52, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: N.line, backgroundColor: N.bg, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  ghostT: { fontFamily: F.bold, fontSize: 16, color: N.navy },
  fine: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 18, color: N.mute, marginTop: 14 },
  err: { fontFamily: F.bold, fontSize: 14, color: C.red, marginTop: 14 },
  bottom: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16, maxWidth: 620, width: '100%', alignSelf: 'center' },
  cta: { height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.red, shadowColor: C.red, shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } },
  ctaT: { fontFamily: F.black, fontSize: 18, color: '#fff' },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#d5d9e3', alignItems: 'center', justifyContent: 'center' },
  seg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#d7dbe6' },
  abs: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: N.navy, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11 },
  absL: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  absK: { fontFamily: F.xbold, fontSize: 10, letterSpacing: 1.6, color: '#9aa6c4' },
  absD: { fontFamily: F.black, fontSize: 19, color: '#fff' },
  absW: { fontFamily: F.black, fontSize: 21, color: '#fff', lineHeight: 23 },
  absWl: { fontFamily: F.bold, fontSize: 11.5, color: '#c9d0e2' },
  noteL: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: N.greenBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  noteT: { flex: 1, fontFamily: F.bold, fontSize: 13.5, lineHeight: 18, color: '#14603c' },
  secT: { fontFamily: F.xbold, fontSize: 11.5, letterSpacing: 1.2, color: N.soft, marginTop: 14, marginBottom: 7 },
  tl: { borderWidth: 1.5, borderColor: N.line, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 8, alignItems: 'center', gap: 4, backgroundColor: '#fff' },
  tlT: { fontFamily: F.xbold, fontSize: 15, color: N.navy, textAlign: 'center' },
  tlS: { fontFamily: F.medium, fontSize: 11.5, color: N.mute, textAlign: 'center' },
  sexT: { flex: 1, borderWidth: 1.5, borderColor: N.line, borderRadius: 14, height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff' },
  sexI: { fontFamily: F.black, fontSize: 19, color: N.navy },
  rv: { fontFamily: F.black, fontSize: 26, color: N.navy, minWidth: 82, letterSpacing: -0.5 },
  rvU: { fontFamily: F.bold, fontSize: 14, color: N.soft },
  rb: { flex: 1, height: 44, borderRadius: 12, backgroundColor: N.bg, overflow: 'hidden', cursor: 'ew-resize', userSelect: 'none', touchAction: 'none' } as any,
  rn: { position: 'absolute', left: '50%', marginLeft: -1.5, top: 0, bottom: 8, width: 3, borderRadius: 2, backgroundColor: C.red },
  pm: { width: 34, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: N.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  pmT: { fontFamily: F.black, fontSize: 15, color: N.navy, lineHeight: 17 },
  fill: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: N.greenBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11 },
  fillS: { flex: 1, fontFamily: F.bold, fontSize: 14, color: '#14603c' },
  fillV: { fontFamily: F.black, fontSize: 20, color: N.navy },
  fillE: { fontFamily: F.semi, fontSize: 14, color: N.mute, textDecorationLine: 'underline' },
  grid3: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile3: { width: '31.5%', height: 50, borderRadius: 14, borderWidth: 1.5, borderColor: N.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  nothing: { marginTop: 14, height: 56, borderRadius: 14, backgroundColor: N.navy, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  nothingT: { fontFamily: F.black, fontSize: 16.5, color: '#fff' },
});
