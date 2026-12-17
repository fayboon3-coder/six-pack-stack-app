import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { F } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { isCoached } from '../lib/access';
import { track } from '../lib/track';
import { D, ICONS } from './HomeWhoop';

const BOON = require('../../assets/hero/boon_avatar.jpg');

type Tab = { key: string; path: string; also: string[]; label: string; d: string };
const CORNER: Tab = { key: 'corner', path: '/corner', also: ['boon'], label: 'Coach', d: '' };
const LEFT: Tab[] = [
  { key: 'index', path: '/', also: ['you'], label: 'Home', d: ICONS.home },
  { key: 'food', path: '/food', also: ['plan'], label: 'Food', d: ICONS.food },
];
const RIGHT: Tab[] = [
  { key: 'train', path: '/train', also: [], label: 'Train', d: ICONS.train },
  { key: 'progress', path: '/progress', also: [], label: 'Progress', d: ICONS.progress },
];
const ADD = [
  { t: 'Snap a meal', s: 'Photo in, calories and protein out', path: '/scan', d: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
  { t: 'Log food', s: 'Search, type it or pick a meal', path: '/food', d: ICONS.food },
  { t: 'Weigh in', s: 'Keeps your Abs Day honest', path: '/weigh-in', d: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 9.5a4 4 0 0 1 7 0M12 9.5l1.4-1.8' },
  { t: 'Workout', s: "Today's training", path: '/train', d: ICONS.train },
];

/** Dark tab bar: Home · Food · + · Train · Progress (Coach first for 1:1 clients). The + logs anything. */
export default function TabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const cur = state?.routes?.[state.index]?.name;
  const { profile, isCoachAccount, viewAs } = useAuth();
  const coached = isCoached(profile) && (!isCoachAccount || viewAs === 'coached');
  const [open, setOpen] = useState(false);
  const left = coached ? [CORNER, ...LEFT] : LEFT;
  const go = (t: Tab) => { if (navigation?.navigate) navigation.navigate(t.key as never); else router.navigate(t.path as any); };
  const Btn = (t: Tab) => {
    const on = cur === t.key || t.also.includes(cur);
    const color = on ? '#fff' : D.dim;
    return (
      <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => { if (on && t.key !== 'train') return; go(t); }} style={st.btn}>
        {t.key === 'corner'
          ? <View style={[st.boon, on && { borderColor: D.fuel }]}><Image source={BOON} style={st.boonImg} /></View>
          : <Svg width={22} height={22} viewBox="0 0 24 24"><Path d={t.d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>}
        <Text style={[st.lab, { color }]}>{t.label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[st.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={st.bar}>
        {left.map(Btn)}
        <Pressable accessibilityRole="button" accessibilityLabel="Log something" onPress={() => { track('plus_open'); setOpen(true); }} style={st.plusWrap}>
          <View style={st.plus}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d={ICONS.plus} stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></Svg></View>
        </Pressable>
        {RIGHT.map(Btn)}
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={st.dim} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
          <View style={st.grab} />
          {ADD.map((a) => (
            <Pressable key={a.t} accessibilityRole="button" onPress={() => { setOpen(false); track('plus_pick', { to: a.path }); router.push(a.path as any); }} style={st.item}>
              <View style={st.itemI}><Svg width={20} height={20} viewBox="0 0 24 24"><Path d={a.d} stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
              <View style={{ flex: 1 }}><Text style={st.itemT}>{a.t}</Text><Text style={st.itemS}>{a.s}</Text></View>
            </Pressable>
          ))}
        </View>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#07080b', borderTopWidth: 1, borderTopColor: '#15171d' },
  bar: { height: 60, flexDirection: 'row', alignItems: 'center', maxWidth: 560, width: '100%', alignSelf: 'center', paddingHorizontal: 6 },
  btn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, height: 56 },
  lab: { fontFamily: F.bold, fontSize: 10 },
  plusWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 46, height: 46, borderRadius: 15, backgroundColor: D.fuel, alignItems: 'center', justifyContent: 'center' },
  boon: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  boonImg: { width: '100%', height: '100%' },
  dim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#0e1015', borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: '#191c24', paddingHorizontal: 16, paddingTop: 10, gap: 6 },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#2a2e39', alignSelf: 'center', marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 6 },
  itemI: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#1a1d24', alignItems: 'center', justifyContent: 'center' },
  itemT: { fontFamily: F.xbold, fontSize: 16, color: '#fff' },
  itemS: { fontFamily: F.semi, fontSize: 12.5, color: '#7d8396', marginTop: 1 },
});
