import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useAuth } from '../src/lib/auth';
import { C, F } from '../src/lib/theme';
import Page from '../src/components/Page';
import { RoundBtn } from '../src/components/PageTitle';
import { exName } from '../src/lib/workoutMeta';
import { exercises } from '../src/lib/program';
import { bestOf, isBarbell, platesLabel, sessionMaxes, volumeOf, type Session } from '../src/lib/lifts';
import { history, readNotes } from '../src/lib/liftStore';
import { e1rm } from '../src/lib/trend';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const day = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** One exercise over time: best set, estimated max chart, every session. */
export default function Exercise() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, session } = useAuth();
  const router = useRouter();
  const [hist, setHist] = useState<Session[] | null>(null);
  const [note, setNote] = useState('');
  const [w, setW] = useState(0);

  useEffect(() => {
    if (!id) return;
    history(session?.user.id, [id], '9999-12-31').then((h) => setHist(h[id] || [])).catch(() => setHist([]));
    readNotes().then((n) => setNote(n[id] || ''));
  }, [id, session]);

  const raw = id ? exName(id, plan) : '';
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  const all = (hist || []).flatMap((s) => s.sets);
  const best = bestOf(all);
  const maxes = sessionMaxes(hist || []);
  const first = maxes.find((n) => n > 0) || 0, lastM = maxes[maxes.length - 1] || 0;
  const gain = first ? Math.round(((lastM - first) / first) * 100) : 0;
  const vol = volumeOf(all.map((s) => ({ w: Number(s.weight) || 0, r: Number(s.reps) || 0 })));

  const header = (
    <View style={st.head}>
      <RoundBtn kind="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Text style={st.headT} numberOfLines={1}>History</Text>
    </View>
  );

  return (
    <Page header={header} tabs={false} style={{ gap: 14 }}>
      <Text style={st.title} accessibilityRole="header">{name}</Text>
      {!!exercises[id || '']?.cues?.length && <Text style={st.cue}>{exercises[id!].cues[0]}</Text>}

      <View style={st.tiles}>
        <Tile v={best.w ? `${best.w}×${best.r}` : best.r ? `BW×${best.r}` : '–'} l="Best set" />
        <Tile v={best.e ? `${fmt(best.e)}` : '–'} l="Est. max (lbs)" />
        <Tile v={gain ? `${gain > 0 ? '+' : ''}${gain}%` : '–'} l="Since start" green={gain > 0} />
      </View>

      <View style={st.card} onLayout={(e) => setW(e.nativeEvent.layout.width - 32)}>
        <Text style={st.cardK}>ESTIMATED MAX, EACH SESSION</Text>
        {maxes.filter((n) => n > 0).length >= 2 && w > 0 ? <Chart pts={(hist || []).map((s, k) => ({ d: s.date, v: maxes[k] })).filter((p) => p.v > 0)} width={w} /> : (
          <Text style={st.empty}>{hist == null ? 'Loading…' : 'Log this exercise twice and your strength line shows up here.'}</Text>
        )}
      </View>

      {!!note && (
        <View style={st.noteCard}><Text style={st.noteK}>YOUR NOTE</Text><Text style={st.noteT}>{note}</Text></View>
      )}

      <View style={st.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={st.cardK}>SESSIONS</Text>
          <Text style={st.meta}>{(hist || []).length} · {fmt(vol)} lbs moved</Text>
        </View>
        {[...(hist || [])].reverse().map((s, k) => {
          const top = s.sets.reduce((a, b) => (e1rm(Number(b.weight) || 0, Number(b.reps) || 0) > e1rm(Number(a.weight) || 0, Number(a.reps) || 0) ? b : a), s.sets[0] || { weight: 0, reps: 0 });
          return (
            <View key={s.date} style={[st.sRow, k > 0 && st.hair]}>
              <Text style={st.sDate}>{day(s.date)}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.sSets} numberOfLines={2}>{s.sets.map((x) => `${x.weight || 'BW'}×${x.reps ?? '–'}`).join('   ')}</Text>
                {isBarbell(id || '') && Number(top?.weight) > 45 && <Text style={st.meta}>{platesLabel(Number(top.weight))}</Text>}
              </View>
            </View>
          );
        })}
        {hist && !hist.length && <Text style={st.empty}>No sets logged yet.</Text>}
      </View>
    </Page>
  );
}

function Tile({ v, l, green }: { v: string; l: string; green?: boolean }) {
  return (
    <View style={st.tile}>
      <Text style={[st.tileV, green && { color: C.green }]} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
      <Text style={st.tileL}>{l}</Text>
    </View>
  );
}

function Chart({ pts, width, height = 170 }: { pts: { d: string; v: number }[]; width: number; height?: number }) {
  const pad = { l: 34, r: 10, t: 14, b: 22 };
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  const span = Math.max(10, hi - lo);
  const y0 = lo - span * 0.15, y1 = hi + span * 0.15;
  const x = (k: number) => pad.l + (k / Math.max(1, pts.length - 1)) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - y0) / (y1 - y0)) * (height - pad.t - pad.b);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${d} L${x(pts.length - 1)},${height - pad.b} L${x(0)},${height - pad.b} Z`;
  return (
    <Svg width={width} height={height}>
      {[hi, lo].map((v) => (
        <React.Fragment key={v}>
          <Line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="#e6e8ef" strokeDasharray="3 4" />
          <SvgText x={pad.l - 6} y={y(v) + 4} fontSize={11} fill={C.muted} textAnchor="end">{Math.round(v)}</SvgText>
        </React.Fragment>
      ))}
      <Path d={area} fill="rgba(18,128,79,0.08)" />
      <Path d={d} stroke={C.green} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, k) => <Circle key={k} cx={x(k)} cy={y(p.v)} r={k === pts.length - 1 ? 5 : 3} fill={k === pts.length - 1 ? C.green : '#fff'} stroke={C.green} strokeWidth={2} />)}
      <SvgText x={x(0)} y={height - 4} fontSize={11} fill={C.muted}>{day(pts[0].d)}</SvgText>
      <SvgText x={x(pts.length - 1)} y={height - 4} fontSize={11} fill={C.muted} textAnchor="end">{day(pts[pts.length - 1].d)}</SvgText>
    </Svg>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  headT: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  title: { fontFamily: F.black, fontSize: 30, letterSpacing: -0.8, color: C.ink },
  cue: { fontFamily: F.medium, fontSize: 14, color: C.muted, marginTop: -6 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: 18, backgroundColor: C.card, paddingVertical: 14, paddingHorizontal: 12, gap: 4 },
  tileV: { fontFamily: F.black, fontSize: 19, color: C.ink, fontVariant: ['tabular-nums'] },
  tileL: { fontFamily: F.semi, fontSize: 12, color: C.muted },
  card: { borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 16, gap: 8 },
  cardK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2, color: C.muted },
  meta: { fontFamily: F.medium, fontSize: 12.5, color: C.muted },
  empty: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.muted, paddingVertical: 8 },
  sRow: { flexDirection: 'row', gap: 14, paddingVertical: 12 },
  hair: { borderTopWidth: 1, borderTopColor: '#eceef3' },
  sDate: { width: 56, fontFamily: F.bold, fontSize: 14, color: C.ink },
  sSets: { fontFamily: F.semi, fontSize: 14, color: C.ink, fontVariant: ['tabular-nums'] },
  noteCard: { borderRadius: 16, backgroundColor: '#fff8e6', borderWidth: 1, borderColor: '#f0deb0', padding: 14, gap: 2 },
  noteK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: '#a86400' },
  noteT: { fontFamily: F.medium, fontSize: 15, color: C.ink },
});
