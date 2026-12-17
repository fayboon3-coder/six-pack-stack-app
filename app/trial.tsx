import { absDateOf, projection } from '../src/lib/quiz';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AFTER_TRIAL_KEY } from '../src/lib/afterTrial';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import { useAuth } from '../src/lib/auth';
import { F } from '../src/lib/theme';
import { useSubscribe, type PlanId } from '../src/components/Offers';
import { isFree, PRIVACY_URL, TERMS_URL } from '../src/lib/access';
import { track } from '../src/lib/track';

/**
 * The offer after "Your plan is ready" (Dec 2026): one clean screen, in the style of the
 * top subscription apps. Their date, how the trial works as a timeline, yearly picked,
 * one dark button. Under it, a clear second way in: "Not now, try it free with no card"
 * (the free version: weeks 1–2 open, the rest unlock with the subscription).
 */

const P = { ink: '#0f1424', navy: '#141c33', mid: '#3b4566', pale: '#c9cfdc', mute: '#5b6378', soft: '#9aa1b2', line: '#e8eaf0', green: '#1f9d5f', bg: '#ffffff' };

const ICON = {
  lock: 'M8 11V8a4 4 0 0 1 7.5-2',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z',
};
const StepIco = ({ k }: { k: keyof typeof ICON }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    {k === 'lock' && <Rect x={5} y={11} width={14} height={9} rx={2} stroke="#fff" strokeWidth={2.2} fill="none" />}
    <Path d={ICON[k]} stroke="#fff" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
const Tick = ({ size = 20, bg = P.ink }: { size?: number; bg?: string }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
  </View>
);

/** Fades and lifts in once, with a small stagger. */
function Rise({ delay = 0, children, style }: { delay?: number; children: React.ReactNode; style?: any }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 480, delay, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>{children}</Animated.View>;
}

const num = (p: string) => { const m = /([\d.,]+)/.exec(p || ''); return m ? Number(m[1].replace(/,/g, '')) : 0; };
const cur = (p: string) => (/^[^\d]*/.exec(p || '')?.[0] || '$').trim() || '$';

export default function TrialOffer() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { plan, profile } = useAuth();
  const sub = useSubscribe('after_plan', 'yearly');
  const { plan: pick, setPlan, price, trial, start, doRestore, busy, msg, can, live, legal } = sub;
  const t = trial(pick);
  const days = t ? (/week/.test(t) ? (parseInt(t, 10) || 0) * 7 : /month/.test(t) ? (parseInt(t, 10) || 0) * 30 : parseInt(t, 10) || 0) : 0;
  const on = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

  // Came straight from the plan quiz: after the offer, show "You're in" once; otherwise Today.
  const [next, setNext] = useState<'/ready' | '/'>('/');
  useEffect(() => { AsyncStorage.getItem(AFTER_TRIAL_KEY).then((v) => { if (v === 'ready') setNext('/ready'); }).catch(() => {}); }, []);
  const leave = (to: '/ready' | '/') => { AsyncStorage.removeItem(AFTER_TRIAL_KEY).catch(() => {}); router.replace(to); };
  // Already paid (e.g. they just subscribed): straight in.
  useEffect(() => {
    if (!profile || isFree(profile)) return;
    AsyncStorage.getItem(AFTER_TRIAL_KEY).then((v) => leave(v === 'ready' ? '/ready' : '/')).catch(() => leave('/'));
  }, [profile?.tier]);
  const notNow = (where: string) => { track('paywall_not_now', { where }); leave(next); };

  const quiz = (profile as any)?.quiz;
  const abs = absDateOf(plan, quiz);
  const p = quiz?.weight ? projection(quiz) : null;
  const goal = abs || (p ? p.end12 : '');
  const workouts = (parseInt(quiz?.days, 10) || 3) * 12;

  const yr = num(price('yearly')), mo = num(price('monthly'));
  const yrMo = yr ? `${cur(price('yearly'))}${(yr / 12).toFixed(2)}` : '';
  const save = yr && mo ? Math.round((1 - yr / (mo * 12)) * 100) : 0;

  const steps: { k: keyof typeof ICON; h: string; b: string; bg: string }[] = days ? [
    { k: 'lock', h: 'Today', b: `All ${workouts} workouts, your meals and food logging unlock.`, bg: P.navy },
    { k: 'bell', h: `In ${days - 2} days`, b: "I'll email you a reminder.", bg: P.mid },
    { k: 'star', h: `In ${days} days`, b: `Plan continues ${on(days)}. Cancel before and pay $0.`, bg: P.pale },
  ] : [
    { k: 'lock', h: 'Today', b: `Your whole plan unlocks: ${workouts} workouts, your meals, food logging and your progress tracker.`, bg: P.navy },
    { k: 'star', h: 'Every week', b: 'Your calories adjust to your real weight. Cancel anytime.', bg: P.pale },
  ];

  const Plan = ({ id, title }: { id: PlanId; title: string }) => {
    const sel = pick === id;
    const yearly = id === 'yearly';
    return (
      <Pressable accessibilityRole="radio" accessibilityState={{ selected: sel }} onPress={() => setPlan(id)}
        style={[s.plan, sel && s.planOn]}>
        {yearly && !!save && <View style={s.tag}><Text style={s.tagT}>BEST VALUE · SAVE {save}%</Text></View>}
        <View style={s.planTop}>
          <Text style={s.planName}>{title}</Text>
          {sel ? <Tick size={22} bg={P.navy} /> : <View style={s.radio} />}
        </View>
        <Text style={s.planPrice}>{yearly && yrMo ? yrMo : price(id)}<Text style={s.planPer}> /mo</Text></Text>
        {yearly && <Text style={s.planSub}>{price('yearly')} a year</Text>}
        {!yearly && <Text style={s.planSub}>Billed monthly</Text>}
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 250 + insets.bottom, paddingHorizontal: 24, maxWidth: 520, width: '100%', alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => notNow('close')} hitSlop={12} style={s.x}>
          <Svg width={12} height={12} viewBox="0 0 24 24"><Path d="M5 5l14 14M19 5L5 19" stroke={P.soft} strokeWidth={3} strokeLinecap="round" /></Svg>
        </Pressable>
        <Rise style={{ paddingRight: 34 }}>
          <Text style={s.h1} accessibilityRole="header">
            {days ? `Start your ${t} free` : 'Start your plan'}{goal ? <> and get to <Text style={{ color: P.green }}>{goal}</Text>.</> : '.'}
          </Text>
        </Rise>

        <Rise delay={80} style={{ marginTop: 22 }}>
          <View style={s.rail} />
          {steps.map((x, i) => (
            <View key={x.h} style={[s.step, i === steps.length - 1 && { marginBottom: 0 }]}>
              <View style={[s.ico, { backgroundColor: x.bg }]}><StepIco k={x.k} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.stepH}>{x.h}</Text>
                <Text style={s.stepB}>{x.b}</Text>
              </View>
            </View>
          ))}
        </Rise>

        <Rise delay={160} style={s.plans}>
          <Plan id="monthly" title="Monthly" />
          <Plan id="yearly" title="Yearly" />
        </Rise>

        {!!msg && <Text style={s.msg}>{msg}</Text>}
        <Text style={s.legal}>{legal}</Text>
      </ScrollView>

      {/* Always on screen: the trial button, and the no-card way in. */}
      <View style={[s.foot, { paddingBottom: 14 + insets.bottom }]}>
        <View style={{ maxWidth: 520, width: '100%', alignSelf: 'center', paddingHorizontal: 24 }}>
          {!!t && <View style={s.noPay}><Tick size={18} /><Text style={s.noPayT}>No payment due now</Text></View>}
          <Pressable accessibilityRole="button" onPress={() => start('paywall')} disabled={!can || !!busy}
            style={({ pressed }) => [s.cta, (!can || !!busy) && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.985 }] }]}>
            {busy === 'buy' ? <ActivityIndicator color="#fff" /> : <Text style={s.ctaT}>{!can ? 'Opens with the App Store launch' : t ? `Start my ${t} free` : pick === 'yearly' ? 'Start yearly' : 'Start monthly'}</Text>}
          </Pressable>
          <Text style={s.then}>{t ? `${t.charAt(0).toUpperCase() + t.slice(1)} free, then ` : ''}{pick === 'yearly' ? `${price('yearly')} per year${yrMo ? ` (${yrMo}/mo)` : ''}` : `${price('monthly')} per month`}</Text>
          <Pressable accessibilityRole="button" onPress={() => notNow('no_card')} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }}>
            <Text style={s.alt}>Not now, try it free with no card</Text>
          </Pressable>
          <View style={s.links}>
            {live && <Pressable accessibilityRole="button" onPress={doRestore} disabled={!!busy} hitSlop={8}><Text style={s.link}>{busy === 'restore' ? 'Restoring…' : 'Restore'}</Text></Pressable>}
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(TERMS_URL)} hitSlop={8}><Text style={s.link}>Terms</Text></Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} hitSlop={8}><Text style={s.link}>Privacy</Text></Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  x: { position: 'absolute', right: 0, top: 6, zIndex: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: '#f2f3f6', alignItems: 'center', justifyContent: 'center' },
  h1: { fontFamily: F.black, fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: P.ink, marginTop: 6 },
  rail: { position: 'absolute', left: 15, top: 18, bottom: 24, width: 8, borderRadius: 5, backgroundColor: P.pale },
  step: { flexDirection: 'row', gap: 14, marginBottom: 16, alignItems: 'center' },
  ico: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  stepH: { fontFamily: F.black, fontSize: 16, color: P.ink },
  stepB: { fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: P.mute, marginTop: 1 },
  plans: { flexDirection: 'row', gap: 12, marginTop: 28 },
  plan: { flex: 1, borderWidth: 1.5, borderColor: P.line, borderRadius: 18, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 14, backgroundColor: '#fff' },
  planOn: { borderWidth: 2.5, borderColor: P.navy, paddingHorizontal: 13, paddingTop: 15, paddingBottom: 13 },
  tag: { position: 'absolute', top: -12, alignSelf: 'center', backgroundColor: P.navy, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagT: { fontFamily: F.xbold, fontSize: 10, letterSpacing: 0.6, color: '#fff' },
  planTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planName: { fontFamily: F.semi, fontSize: 15, color: P.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: P.line },
  planPrice: { fontFamily: F.black, fontSize: 22, color: P.ink, marginTop: 6, letterSpacing: -0.4 },
  planPer: { fontFamily: F.semi, fontSize: 13, color: P.mute, letterSpacing: 0 },
  planSub: { fontFamily: F.medium, fontSize: 12.5, color: P.mute, marginTop: 2 },
  noPay: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10 },
  noPayT: { fontFamily: F.bold, fontSize: 14.5, color: P.ink },
  msg: { fontFamily: F.bold, fontSize: 14, color: P.ink, textAlign: 'center', marginTop: 14 },
  legal: { fontFamily: F.medium, fontSize: 11, lineHeight: 16, color: P.soft, textAlign: 'center', marginTop: 20 },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, backgroundColor: 'rgba(255,255,255,0.97)', borderTopWidth: 1, borderTopColor: '#f0f1f5' },
  cta: { height: 56, borderRadius: 999, backgroundColor: P.ink, alignItems: 'center', justifyContent: 'center' },
  ctaT: { fontFamily: F.bold, fontSize: 17.5, color: '#fff' },
  then: { fontFamily: F.medium, fontSize: 12.5, color: P.mute, textAlign: 'center', marginTop: 8 },
  alt: { fontFamily: F.bold, fontSize: 15, color: P.ink, textDecorationLine: 'underline' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 10 },
  link: { fontFamily: F.medium, fontSize: 12, color: P.soft },
});
