import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Stop } from 'react-native-svg';
import { F } from '../lib/theme';

/**
 * The abs date graphic (same card as the Stack Score hero): the date big, the path from today's
 * weight to the goal, and the three phases under it. A "you are here" dot sits on week 1.
 */
export default function AbsPath({ date, from, to, weeks = 12, muscle, week = 1, width = 320 }: {
  date: string; from?: number | null; to?: number | null; weeks?: number; muscle?: boolean; week?: number; width?: number;
}) {
  const W = Math.max(240, width - 40), H = 120, top = 14, bot = 100, px = 8;
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, e = muscle ? t : 1 - Math.pow(1 - t, 1.35);
    pts.push([px + t * (W - 2 * px), muscle ? bot - e * (bot - top) : top + e * (bot - top)]);
  }
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${d} L${pts[24][0]} ${bot + 6} L${pts[0][0]} ${bot + 6} Z`;
  const here = pts[Math.min(24, Math.round(((week - 1) / Math.max(1, weeks)) * 24))];
  const end = pts[24];
  const pulse = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(grow, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true })).start();
  }, []);
  const [mon, day] = date.split(' ');
  return (
    <View style={s.card}>
      <View style={s.head}>
        <View style={s.kRow}><View style={s.kDot} /><Text style={s.k}>{muscle ? 'YOUR GOAL DATE' : 'YOUR ABS DATE'}</Text></View>
        <Text style={s.weeks}>{weeks} weeks</Text>
      </View>
      <Animated.View style={{ opacity: grow, transform: [{ translateY: grow.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
        <Text style={s.date} numberOfLines={1} adjustsFontSizeToFit>{mon} <Text style={{ color: '#ff6a5f' }}>{day}</Text></Text>
      </Animated.View>
      {!!from && !!to && <Text style={s.sub}>{Math.round(from)} lbs today → {Math.round(to)} lbs{muscle ? '' : ', abs showing'}</Text>}
      <View style={{ height: H, marginTop: 10 }}>
        <Svg width={W} height={H}>
          <Defs>
            <SvgGrad id="ap" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ff5a4f" stopOpacity={0.35} /><Stop offset="1" stopColor="#ff5a4f" stopOpacity={0} /></SvgGrad>
          </Defs>
          {[0.25, 0.5, 0.75].map((f) => <Path key={f} d={`M${px} ${top + f * (bot - top)} H${W - px}`} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />)}
          <Path d={area} fill="url(#ap)" />
          <Path d={d} stroke="#ff5a4f" strokeWidth={3.5} fill="none" strokeLinecap="round" />
          <Circle cx={end[0]} cy={end[1]} r={11} fill="rgba(47,209,127,0.25)" />
          <Circle cx={end[0]} cy={end[1]} r={6.5} fill="#2fd17f" />
          <Circle cx={here[0]} cy={here[1]} r={7} fill="#fff" stroke="#141c33" strokeWidth={3} />
        </Svg>
        <View style={[s.here, { left: Math.min(W - 92, Math.max(0, here[0] - 10)), top: here[1] + 12 }]}><Text style={s.hereT}>You are here</Text></View>
        <Animated.View pointerEvents="none" style={[s.ring, { left: end[0] - 14, top: end[1] - 14, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.8] }) }] }]} />
      </View>
      <View style={s.phases}>
        {['Start', 'Stack', muscle ? 'Build' : 'Six-Pack'].map((p, i) => (
          <View key={p} style={[s.ph, i === 0 && s.phOn]}><Text style={[s.phT, i === 0 && { color: '#141c33' }]}>{p}</Text></View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#1b2547', borderRadius: 26, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', padding: 20, paddingBottom: 16, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 30, shadowOffset: { width: 0, height: 18 }, elevation: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2fd17f' },
  k: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.6, color: '#c7cde0' },
  weeks: { fontFamily: F.bold, fontSize: 12.5, color: '#8f98b5' },
  date: { fontFamily: F.black, fontSize: 64, lineHeight: 70, letterSpacing: -2.4, color: '#fff', marginTop: 6 },
  sub: { fontFamily: F.bold, fontSize: 14.5, color: '#ffb4ad' },
  here: { position: 'absolute', backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  hereT: { fontFamily: F.xbold, fontSize: 11, color: '#141c33' },
  ring: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#2fd17f' },
  phases: { flexDirection: 'row', gap: 6, marginTop: 8 },
  ph: { flex: 1, height: 30, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  phOn: { backgroundColor: '#fff' },
  phT: { fontFamily: F.xbold, fontSize: 12.5, color: '#c7cde0' },
});

export const absStyles = StyleSheet.create({});
