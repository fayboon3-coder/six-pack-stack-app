import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { C, F } from '../src/lib/theme';
import Page from '../src/components/Page';
import { RoundBtn } from '../src/components/PageTitle';
import { MEASURES, readMeasures, saveMeasure, type Measure } from '../src/lib/liftStore';
import { isoDate } from '../src/lib/logs';
import { track } from '../src/lib/track';

/** Body measurements: waist first (the best fat-loss number after the trend), then the rest. */
export default function MeasureScreen() {
  const router = useRouter();
  const [all, setAll] = useState<Measure[]>([]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => { readMeasures().then((m) => {
    setAll(m);
    const t = m.find((x) => x.date === isoDate());
    if (t) setVals(Object.fromEntries(MEASURES.map(({ k }) => [k, t[k] != null ? String(t[k]) : ''])));
  }); }, []);

  const last = [...all].reverse().find((m) => m.date !== isoDate());
  const first = all[0];
  const save = async () => {
    const m: Measure = { date: isoDate() };
    MEASURES.forEach(({ k }) => { const n = Number(vals[k]); if (n > 5 && n < 100) (m as any)[k] = n; });
    if (Object.keys(m).length === 1) return;
    setAll(await saveMeasure(m));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track('measure_saved', { n: Object.keys(m).length - 1 });
    setSaved(true);
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/progress')), 700);
  };

  const header = (
    <View style={st.head}>
      <RoundBtn kind="close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />
      <Text style={st.headT}>Measurements</Text>
    </View>
  );
  const footer = (
    <Pressable accessibilityRole="button" onPress={save} style={[st.save, saved && { backgroundColor: C.green }]}>
      <Text style={st.saveT}>{saved ? 'Saved ✓' : 'Save'}</Text>
    </Pressable>
  );

  return (
    <Page header={header} footer={footer} tabs={false} style={{ gap: 16, paddingHorizontal: 20 }}>
      <Text style={st.title}>Inches, every 2 weeks</Text>
      <Text style={st.sub}>Same time of day, tape snug but not tight. Your waist shrinking while the scale stalls means you're still losing fat.</Text>
      {MEASURES.map(({ k, label, how }) => {
        const was = last?.[k], start = first?.[k];
        const n = Number(vals[k]);
        const diff = start != null && n ? Math.round((n - start) * 100) / 100 : null;
        return (
          <View key={k} style={st.row}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={st.label}>{label}</Text>
              <Text style={st.how}>{how}</Text>
              {was != null && <Text style={st.was}>Last time {was}"{diff ? ` · ${diff > 0 ? '+' : ''}${diff}" since start` : ''}</Text>}
            </View>
            <TextInput value={vals[k] || ''} onChangeText={(t) => setVals({ ...vals, [k]: t.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad"
              placeholder={was != null ? String(was) : '–'} placeholderTextColor="#141c3359" accessibilityLabel={`${label} in inches`} style={st.input} />
            <Text style={st.unit}>in</Text>
          </View>
        );
      })}
    </Page>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  headT: { fontFamily: F.bold, fontSize: 16, color: C.ink },
  title: { fontFamily: F.black, fontSize: 28, letterSpacing: -0.6, color: C.ink },
  sub: { fontFamily: F.medium, fontSize: 15, lineHeight: 22, color: C.muted, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18, paddingHorizontal: 18, borderRadius: 22, backgroundColor: C.card },
  label: { fontFamily: F.xbold, fontSize: 17, color: C.ink },
  how: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  was: { fontFamily: F.semi, fontSize: 12.5, color: C.green, marginTop: 2 },
  input: { width: 84, height: 50, borderRadius: 14, backgroundColor: C.bg, fontFamily: F.black, fontSize: 20, color: C.ink, textAlign: 'center' },
  unit: { fontFamily: F.semi, fontSize: 14, color: C.muted, width: 16 },
  save: { flex: 1, height: 54, borderRadius: 27, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center' },
  saveT: { fontFamily: F.bold, fontSize: 17, color: '#fff' },
});
