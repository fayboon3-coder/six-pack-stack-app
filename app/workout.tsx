import { track } from '../src/lib/track';
import { askForRatingAfterWin } from '../src/lib/rating';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { InputAccessoryView, Keyboard, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../src/lib/auth';
import { C, E, F } from '../src/lib/dark';
import { Button } from '../src/components/ui';
import { CheckIcon, FlameIcon, TrophyIcon } from '../src/components/icons';
import { exercises, repsOf, setsFor, weekOf } from '../src/lib/program';
import { isoDate, lastSession, saveSet } from '../src/lib/logs';
import { isLocked } from '../src/lib/access';
import { getStreak } from '../src/lib/streak';
import { CoachCard } from '../src/components/Coach';
import SwapSheet from '../src/components/SwapSheet';
import { exName } from '../src/lib/workoutMeta';
import FormVideo from '../src/components/FormVideo';
import Thumb from '../src/components/Thumb';
import { applySwap, resetSwap, type TrainCfg } from '../src/lib/training';
import { canEditTraining, saveTraining } from '../src/lib/trainingSave';
import { suggestFromLift, suggestNext, type SetRec, type Suggestion } from '../src/lib/trend';
import { bestOf, isBarbell, platesLabel, prFor, restFor, smartTarget, volumeOf, warmups, type Feedback, type Feel, type Session } from '../src/lib/lifts';
import { history, readFeedback, readNotes, readSupersets, saveFeedback, saveNote, toggleSuperset } from '../src/lib/liftStore';
import { hasPermission } from '../src/lib/reminders';
import { health } from '../src/lib/health';
import { goBack } from '../src/lib/nav';

type Entry = { w: string; r: string; done: boolean; pr?: string };

const LOWER = /squat|deadlift|rdl|leg_press|lunge|hip_thrust|split/;
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
function targetFor(id: string, target: string, last: (SetRec | undefined)[], week: number, lifts?: TrainCfg['lifts']) {
  const lower = LOWER.test(id);
  const hasLog = last.some((s) => s && s.reps != null);
  return (!hasLog && suggestFromLift(target, lifts?.[id], lower)) || suggestNext(target, last, week, lower);
}
const hasReps = (s: { tag: string; weight: number | null } | null) => !!s && (s.tag !== 'start' || s.weight != null);
const ACC = 'setInputs';
const REST_ID = 'sps:rest';
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.max(0, t) % 60).padStart(2, '0')}`;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const FEELS: { k: Feel; label: string }[] = [
  { k: 'easy', label: 'Easy' }, { k: 'right', label: 'Good' }, { k: 'hard', label: 'Hard' }, { k: 'fail', label: 'Too much' },
];
const blank = (): Entry => ({ w: '', r: '', done: false });

/**
 * The workout, as one list (the layout Hevy and Strong made standard): every exercise is a card with its
 * sets, so you see the whole session, tick sets in any order and jump around freely. Finish sits top right.
 */
export default function Workout() {
  const { d } = useLocalSearchParams<{ d: string; i?: string }>();
  const { plan, session, profile, refresh } = useAuth();
  const router = useRouter();
  const dayIdx = Number(d || 0);
  const day = plan?.train.d[dayIdx];
  const week = weekOf(plan?.train.s);
  const [entries, setEntries] = useState<Record<string, Entry[]>>({});
  const [extra, setExtra] = useState<Record<string, number>>({});
  const [warm, setWarm] = useState<Record<string, boolean[]>>({});
  const [warmOpen, setWarmOpen] = useState<Record<string, boolean>>({});
  const [prev, setPrev] = useState<Record<string, SetRec[]>>({});
  const [hist, setHist] = useState<Record<string, Session[]>>({});
  const [fb, setFb] = useState<Record<string, Feedback>>({});
  const [felt, setFelt] = useState<Record<string, { feel?: Feel; joints?: boolean }>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [supers, setSupers] = useState<[number, number][]>([]);
  const [restUntil, setRestUntil] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [startedAt] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [pr, setPr] = useState('');
  const [prs, setPrs] = useState<{ id: string; label: string }[]>([]);
  const [finished, setFinished] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [streak, setStreak] = useState<{ weeks: number; workouts: number } | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [moreFor, setMoreFor] = useState<number | null>(null);
  const [videoFor, setVideoFor] = useState<number | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [openDone, setOpenDone] = useState<Record<string, boolean>>({});
  const buzzed = useRef(false);

  useEffect(() => { if (isLocked(profile, week)) router.replace('/unlock'); }, [profile, week]);
  useEffect(() => {
    if (!day) return;
    const ids = day.x.map((x) => x[0]);
    readFeedback().then(setFb);
    readNotes().then(setNotes);
    readSupersets().then((s) => setSupers(s[day.t] || []));
    history(session?.user.id, ids).then(setHist).catch(() => {});
    if (DEMO) {
      setPrev(Object.fromEntries(ids.map((id, k) => [id, k % 2 ? [{ weight: 50, reps: 10 }, { weight: 50, reps: 9 }, { weight: 50, reps: 8 }] : [{ weight: 135, reps: 10 }, { weight: 135, reps: 10 }, { weight: 135, reps: 10 }]])));
      return;
    }
    if (session) lastSession(session.user.id, ids, isoDate()).then(setPrev);
  }, [day, session]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const restLeft = restUntil ? Math.ceil((restUntil - now) / 1000) : 0;
  useEffect(() => {
    if (restUntil && restLeft <= 0 && !buzzed.current) {
      buzzed.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setRestUntil(0);
    }
  }, [restLeft, restUntil]);

  const startRest = async (secs: number) => {
    buzzed.current = false;
    setRestTotal(secs);
    setRestUntil(Date.now() + secs * 1000);
    if (Platform.OS === 'web') return;
    try {
      await Notifications.cancelScheduledNotificationAsync(REST_ID).catch(() => {});
      if (await hasPermission()) {
        await Notifications.scheduleNotificationAsync({
          identifier: REST_ID,
          content: { title: 'Rest is up', body: "Next set. Let's go.", sound: true },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, secs), repeats: false },
        });
      }
    } catch {}
  };
  const changeRest = (delta: number) => {
    if (!restUntil) return;
    const left = Math.max(1, restLeft + delta);
    setRestTotal((t) => Math.max(left, t + delta));
    startRest(left);
  };
  const skipRest = () => { setRestUntil(0); Notifications.cancelScheduledNotificationAsync(REST_ID).catch(() => {}); };

  // Everything one exercise card needs.
  const calc = (k: number) => {
    const ex = day!.x[k];
    const id = ex[0];
    const lower = LOWER.test(id);
    const p0 = prev[id] || [];
    const myFb = fb[id] && fb[id].date < isoDate() ? fb[id] : null;
    const base = targetFor(id, ex[1], p0, week, plan!.train.cfg?.lifts);
    const sug = smartTarget(base, { target: ex[1], fb: myFb, hist: hist[id], week, lower }) as (Suggestion & { swap?: boolean; extraSet?: boolean }) | null;
    const nSets = Math.max(1, setsFor(ex[1], k, plan!, week) + (sug?.extraSet ? 1 : 0) + (extra[id] || 0));
    const cur = entries[id] || [];
    const list = Array.from({ length: nSets }, (_, j) => cur[j] || blank());
    return { ex, id, lower, p0, sug, nSets, list };
  };

  const doneAll = useMemo(() => Object.values(entries).flat().filter((e) => e.done), [entries]);
  if (!plan || !day) return null;

  const setEntry = (exId: string, j: number, patch: Partial<Entry>, len: number) => {
    setEntries((all) => {
      const cur = Array.from({ length: Math.max(len, (all[exId] || []).length) }, (_, x) => (all[exId] || [])[x] || blank());
      cur[j] = { ...cur[j], ...patch };
      return { ...all, [exId]: cur };
    });
  };

  const tick = async (k: number, j: number) => {
    const { ex, id, p0, sug, nSets, list } = calc(k);
    const e = list[j];
    Keyboard.dismiss();
    if (e.done) return setEntry(id, j, { done: false, pr: undefined }, nSets);
    const p = p0[j];
    const w = e.w || (sug?.weight != null ? String(sug.weight) : p?.weight != null ? String(p.weight) : '');
    const r = e.r || (sug && hasReps(sug) ? String(sug.reps) : p?.reps != null ? String(p.reps) : '');
    const today = list.filter((x, y) => x.done && y !== j).map((x) => ({ weight: Number(x.w) || 0, reps: Number(x.r) || 0 }));
    const b = bestOf([...(hist[id] || []).flatMap((s) => s.sets), ...today]);
    const got = (hist[id] || []).length ? prFor(b, Number(w) || 0, Number(r) || 0) : null;
    setEntry(id, j, { done: true, w, r, pr: got?.label }, nSets);
    Haptics.impactAsync(got ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (got) {
      setPr(`${exName(id, plan)} · ${got.label}`);
      setPrs((all) => [...all.filter((x) => x.id !== id), { id, label: got.label }]);
      setTimeout(() => setPr(''), 4000);
    }
    // Supersets: no rest between the pair, rest after the second one.
    const pair = supers.find((x) => x[0] === k);
    if (!pair) startRest(restFor(ex[1]));
    if (session && !DEMO) {
      await saveSet({ user_id: session.user.id, logged_on: isoDate(), day_label: day.t, exercise_id: id, set_no: j + 1, weight: w ? Number(w) : null, reps: r ? Number(r) : null });
    }
  };

  const setFeel = async (id: string, patch: { feel?: Feel; joints?: boolean }) => {
    const next = { ...felt[id], ...patch };
    setFelt({ ...felt, [id]: next });
    if (next.feel) await saveFeedback(id, { feel: next.feel, joints: !!next.joints });
    track('lift_feel', { feel: next.feel, joints: !!next.joints });
  };

  const cfg = plan.train.cfg as TrainCfg | undefined;
  const doSwap = async (next: TrainCfg) => {
    setSwapFor(null);
    if (!session) return;
    await saveTraining(session.user.id, plan, profile, next);
    await refresh();
  };

  const elapsed = Math.floor((now - startedAt) / 1000);
  const volume = volumeOf(doneAll.map((e) => ({ w: Number(e.w) || 0, r: Number(e.r) || 0 })));
  const dayName = (day.t.split('·')[1] || day.t).trim();

  const finish = async () => {
    setConfirmEnd(false);
    skipRest();
    setFinished(true);
    health.saveWorkout(new Date(startedAt), new Date()).catch(() => {});
    track('workout_done', { prs: prs.length, sets: doneAll.length });
    if (prs.length) askForRatingAfterWin('pr');
    if (session) setStreak(await getStreak(session.user.id, plan.train.d.length));
  };
  const exit = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (finished) {
    const rows = day.x.map((x) => {
      const done = (entries[x[0]] || []).filter((e) => e.done);
      if (!done.length) return null;
      const top = done.reduce((a, b) => (Number(b.w) > Number(a.w) || (Number(b.w) === Number(a.w) && Number(b.r) > Number(a.r)) ? b : a));
      const was = Math.max(0, ...(prev[x[0]] || []).map((s) => Number(s?.weight) || 0));
      return { id: x[0], top, sets: done.length, up: was && Number(top.w) > was ? Number(top.w) - was : 0 };
    }).filter(Boolean) as { id: string; top: Entry; sets: number; up: number }[];
    const share = () => {
      const lines = [`${dayName} done in ${mmss(elapsed)}`, `${doneAll.length} sets · ${fmt(volume)} lbs moved`, ...prs.map((p) => `🏆 ${exName(p.id, plan)}: ${p.label}`), ...rows.map((r) => `${exName(r.id, plan)}: ${r.top.w || 'BW'} × ${r.top.r}`), '', 'Six-Pack Stack · boonfay.com'];
      Share.share({ message: lines.join('\n') }).catch(() => {});
      track('workout_share', { prs: prs.length });
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 48 }}>
          <View style={st.doneHero}>
            <View style={st.doneBadge}><CheckIcon color="#000" size={28} /></View>
            <Text style={st.doneK}>{dayName} · done</Text>
            <Text style={st.doneH}>{prs.length ? `${prs.length} new personal record${prs.length > 1 ? 's' : ''}.` : 'Another one in the bank.'}</Text>
            <View style={st.doneGrid}>
              {[[mmss(elapsed), 'Time'], [String(doneAll.length), 'Sets'], [volume >= 10000 ? `${(volume / 1000).toFixed(1)}k` : fmt(volume), 'Lbs moved'], [String(prs.length), 'PRs']].map(([v, l]) => (
                <View key={l} style={st.doneTile}><Text style={st.doneV}>{v}</Text><Text style={st.doneL}>{l}</Text></View>
              ))}
            </View>
          </View>
          {!!streak && streak.weeks > 0 && (
            <View style={st.streak}><FlameIcon size={22} /><Text style={st.streakT}>{streak.weeks}-week streak. Don't break it.</Text></View>
          )}
          {prs.length > 0 && (
            <View style={st.card}>
              {prs.map((p, k) => (
                <View key={p.id} style={[st.prRow, k > 0 && st.hair]}>
                  <View style={st.prIco}><TrophyIcon color="#a86400" size={18} /></View>
                  <View style={{ flex: 1 }}><Text style={st.prT}>{exName(p.id, plan)}</Text><Text style={st.prS}>{p.label}</Text></View>
                </View>
              ))}
            </View>
          )}
          <View style={st.card}>
            <Text style={st.cardK}>EVERY EXERCISE</Text>
            {rows.map((r, k) => (
              <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/exercise', params: { id: r.id } })} style={[st.sumRow, k > 0 && st.hair]}>
                <Text style={st.sumT} numberOfLines={1}>{exName(r.id, plan)}</Text>
                <Text style={st.sumS}>{r.sets} × · best {r.top.w || 'BW'} × {r.top.r}</Text>
                {r.up > 0 && <Text style={st.up}>+{r.up}</Text>}
              </Pressable>
            ))}
          </View>
          <Pressable accessibilityRole="button" onPress={share} style={st.shareBtn}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" stroke={C.ink} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
            <Text style={st.shareT}>Share this workout</Text>
          </Pressable>
          <CoachCard dark where="workout_done" title="Want me in your corner for the next 12 weeks?"
            body="Your plan in 48 hours, Sunday check-ins with me, and you can text me anytime on WhatsApp." />
          <Button title="Done" onPress={() => goBack(router, '/')} />
        </ScrollView>
      </SafeAreaView>
    );
  }


  const moreEx = moreFor != null ? calc(moreFor) : null;
  const morePair = moreFor != null ? supers.find((p) => p[0] === moreFor || p[1] === moreFor) : undefined;

  const totalSets = day.x.reduce((n, _, k) => n + calc(k).nSets, 0);
  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: E.paper }}>
      {!!pr && (
        <View style={st.prBanner} accessibilityLiveRegion="polite">
          <TrophyIcon color="#fff" size={22} />
          <View style={{ flex: 1 }}><Text style={st.prK}>New personal record</Text><Text style={st.prV}>{pr}</Text></View>
        </View>
      )}

      {/* Header: close, title, Finish */}
      <View style={st.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close workout" onPress={exit} hitSlop={10} style={st.iconBtn}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M6 9l6 6 6-6" stroke={C.ink} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Pressable>
        <Text style={st.topT} numberOfLines={1}>{dayName}</Text>
        <Pressable accessibilityRole="button" onPress={() => (doneAll.length ? setConfirmEnd(true) : exit())} style={st.finishBtn}>
          <Text style={st.finishT}>Finish</Text>
        </Pressable>
      </View>

      {/* Duration · Volume · Sets */}
      <View style={st.stats}>
        <View style={{ flexDirection: 'row' }}>
          <Stat v={mmss(elapsed)} l="Duration" />
          <Stat v={`${fmt(volume)} lbs`} l="Volume" />
          <Stat v={`${doneAll.length}/${totalSets}`} l="Sets" />
        </View>
        <View style={st.progTrack}><View style={[st.progFill, { width: `${Math.min(100, (doneAll.length / Math.max(1, totalSets)) * 100)}%` }]} /></View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: restUntil ? 140 : 60, gap: 14 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
        {day.x.map((_, k) => {
          const { ex, id, p0, sug, nSets, list } = calc(k);
          const bar = isBarbell(id);
          const workW = sug?.weight ?? Math.max(0, ...p0.map((s) => Number(s?.weight) || 0));
          const ups = (k === 0 || bar) ? warmups(workW, bar) : [];
          const open = !!warmOpen[id];
          const allDone = list.every((e) => e.done);
          const f = felt[id] || {};
          const pair = supers.find((p) => p[0] === k || p[1] === k);
          const nextUndone = list.findIndex((e) => !e.done);
          const folded = allDone && !!f.feel && !openDone[id];
          return (
            <View key={id + k} style={[st.ex, allDone && st.exDone]}>
              {/* Exercise header */}
              <View style={st.exHead}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${exName(id, plan)} form`} onPress={() => setVideoFor(k)} style={st.thumbWrap}>
                  <Thumb video={exercises[id]?.video} style={st.thumb} />
                  <View style={st.play}><Svg width={10} height={10} viewBox="0 0 24 24"><Path d="M8 5v14l11-7z" fill="#fff" /></Svg></View>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => (folded ? setOpenDone({ ...openDone, [id]: true }) : router.push({ pathname: '/exercise', params: { id } }))} style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.exName} numberOfLines={2}>{exName(id, plan)}</Text>
                  <Text style={st.exSub}>{allDone ? `${list.length} sets done` : `${nSets} sets · ${repsOf(ex[1])} reps`}{pair ? ' · Superset' : ''}</Text>
                </Pressable>
                {allDone ? (
                  <View style={st.doneDot}><CheckIcon color="#000" size={14} /></View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMoreFor(k)} hitSlop={10} style={st.iconBtn}>
                    <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M5 12h.01M12 12h.01M19 12h.01" stroke={C.ink} strokeWidth={3.6} strokeLinecap="round" /></Svg>
                  </Pressable>
                )}
              </View>
              {!folded && (<>

              {/* Target, one line */}
              {!!sug && !allDone && (
                <View style={[st.targetRow, sug.tag === 'up' && { backgroundColor: E.greenTint }]}>
                  <View style={[st.dot, { backgroundColor: sug.tag === 'up' ? C.green : sug.swap ? '#c47a00' : C.muted }]} />
                  <Text style={st.targetT} numberOfLines={2}>
                    <Text style={{ fontFamily: F.bold, color: sug.tag === 'up' ? C.green : C.ink }}>{sug.weight != null ? `${sug.weight} × ${sug.reps}` : `${sug.reps} reps`}</Text>
                    {'  '}{sug.note}
                  </Text>
                </View>
              )}
              {!!notes[id] && <Text style={st.note} numberOfLines={2}>{notes[id]}</Text>}

              {/* Set table */}
              <View style={st.hRow}>
                <Text style={[st.h, st.cSet]}>SET</Text>
                <Text style={[st.h, st.cPrev]}>PREVIOUS</Text>
                <Text style={[st.h, st.cIn]}>LBS</Text>
                <Text style={[st.h, st.cIn]}>REPS</Text>
                <View style={st.cTick}><CheckIcon color={C.muted} size={13} /></View>
              </View>

              {ups.length > 0 && (
                <Pressable accessibilityRole="button" onPress={() => setWarmOpen({ ...warmOpen, [id]: !open })} style={st.row}>
                  <Text style={[st.setNo, st.cSet, { color: '#c47a00' }]}>W</Text>
                  <Text style={[st.prevT, { flex: 1 }]}>{open ? 'Warm-up' : `${ups.length} warm-up sets`}</Text>
                  <Text style={st.link}>{open ? 'Hide' : 'Show'}</Text>
                </Pressable>
              )}
              {open && ups.map((u, j) => {
                const on = !!(warm[id] || [])[j];
                return (
                  <View key={'w' + j} style={[st.row, on && st.rowDone]}>
                    <Text style={[st.setNo, st.cSet, { color: '#c47a00' }]}>W</Text>
                    <Text style={[st.prevT, st.cPrev]} numberOfLines={1}>{bar ? (u.weight > 45 ? platesLabel(u.weight).replace(' a side', '') : 'Bar') : ''}</Text>
                    <Text style={[st.val, st.cIn]}>{u.weight}</Text>
                    <Text style={[st.val, st.cIn]}>{u.reps}</Text>
                    <Tick on={on} label={`Warm-up set ${j + 1}`} onPress={() => { const c = [...(warm[id] || [])]; c[j] = !c[j]; setWarm({ ...warm, [id]: c }); if (c[j]) Haptics.selectionAsync().catch(() => {}); }} />
                  </View>
                );
              })}

              {list.map((e, j) => {
                const p = p0[j];
                const wPh = sug?.weight != null ? String(sug.weight) : p?.weight != null ? String(p.weight) : '';
                const rPh = sug && hasReps(sug) ? String(sug.reps) : p?.reps != null ? String(p.reps) : '';
                return (
                  <View key={j} style={[st.row, e.done && st.rowDone]}>
                    <Text style={[st.setNo, st.cSet, j === nextUndone && { color: C.red }]}>{j + 1}</Text>
                    <Pressable style={st.cPrev} disabled={!p || e.done} onPress={() => setEntry(id, j, { w: p?.weight != null ? String(p.weight) : '', r: p?.reps != null ? String(p.reps) : '' }, nSets)} accessibilityLabel="Use last time's numbers">
                      <Text style={st.prevT} numberOfLines={1}>{e.pr ? '🏆 PR' : p ? `${p.weight ?? 'BW'} × ${p.reps ?? '–'}` : '–'}</Text>
                    </Pressable>
                    <TextInput value={e.w} editable={!e.done} onChangeText={(t) => setEntry(id, j, { w: t.replace(/[^\d.]/g, '') }, nSets)} keyboardType="decimal-pad"
                      placeholder={wPh} placeholderTextColor="#ffffff55" returnKeyType="done" inputAccessoryViewID={ACC} selectTextOnFocus
                      accessibilityLabel={`${exName(id, plan)} set ${j + 1} weight`} style={[st.input, st.cIn, e.done && st.inputDone]} />
                    <TextInput value={e.r} editable={!e.done} onChangeText={(t) => setEntry(id, j, { r: t.replace(/\D/g, '') }, nSets)} keyboardType="number-pad"
                      placeholder={rPh} placeholderTextColor="#ffffff55" returnKeyType="done" inputAccessoryViewID={ACC} selectTextOnFocus
                      accessibilityLabel={`${exName(id, plan)} set ${j + 1} reps`} style={[st.input, st.cIn, e.done && st.inputDone]} />
                    <Tick on={e.done} label={`Complete ${exName(id, plan)} set ${j + 1}`} onPress={() => tick(k, j)} />
                  </View>
                );
              })}

              <Pressable accessibilityRole="button" onPress={() => setExtra({ ...extra, [id]: (extra[id] || 0) + 1 })} style={st.addSet}>
                <Text style={st.addSetT}>+ Add set</Text>
              </Pressable>

              {/* How it felt: one row, shows once every set is ticked */}
              {allDone && (
                <View style={st.feel}>
                  <Text style={st.feelH}>How did it feel?</Text>
                  <View style={st.feelRow}>
                    {FEELS.map((x) => (
                      <Pressable key={x.k} accessibilityRole="radio" accessibilityState={{ selected: f.feel === x.k }} onPress={() => { setOpenDone({ ...openDone, [id]: false }); setFeel(id, { feel: x.k }); }} style={[st.feelB, f.feel === x.k && st.feelOn]}>
                        <Text style={[st.feelT, f.feel === x.k && { color: '#000' }]}>{x.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!f.joints }} onPress={() => setFeel(id, { joints: !f.joints, feel: f.feel || 'right' })} style={st.jointRow}>
                    <View style={[st.box, f.joints && { backgroundColor: C.red, borderColor: C.red }]}>{f.joints && <CheckIcon color="#fff" size={12} />}</View>
                    <Text style={st.jointT}>Joint pain</Text>
                  </Pressable>
                </View>
              )}
              </>)}
            </View>
          );
        })}

      </ScrollView>

      {Platform.OS === 'ios' && (
        <InputAccessoryView nativeID={ACC}>
          <View style={st.acc}>
            <View style={{ flex: 1 }} />
            <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} hitSlop={10} style={st.accBtn}><Text style={st.accBtnText}>Done</Text></Pressable>
          </View>
        </InputAccessoryView>
      )}

      {/* Rest timer: floats at the bottom only while resting */}
      {!!restUntil && (
        <View style={st.restWrap} pointerEvents="box-none">
          <View style={st.restBar}>
            <View style={[st.restFill, { width: `${Math.max(0, Math.min(100, (restLeft / Math.max(1, restTotal)) * 100))}%` }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="15 seconds less" onPress={() => changeRest(-15)} style={st.restBtn}><Text style={st.restBtnT}>−15</Text></Pressable>
            <Text style={st.restV}>{mmss(restLeft)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more" onPress={() => changeRest(15)} style={st.restBtn}><Text style={st.restBtnT}>+15</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={skipRest} style={[st.restBtn, { backgroundColor: '#fff' }]}><Text style={[st.restBtnT, { color: C.ink }]}>Skip</Text></Pressable>
          </View>
        </View>
      )}

      {/* Form video */}
      <Modal visible={videoFor != null} transparent animationType="fade" onRequestClose={() => setVideoFor(null)}>
        <Pressable style={st.scrim} onPress={() => setVideoFor(null)} />
        {videoFor != null && (
          <View style={st.sheet}>
            <FormVideo id={exercises[day.x[videoFor][0]]?.video} name={exName(day.x[videoFor][0], plan)} target={`${repsOf(day.x[videoFor][1])} reps`} cues={(exercises[day.x[videoFor][0]]?.cues || []).slice(0, 3)} height={220} />
            <View style={{ gap: 10, marginTop: 18 }}>
              {(exercises[day.x[videoFor][0]]?.cues || []).slice(0, 3).map((c, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 12 }}><Text style={st.cueN}>{j + 1}</Text><Text style={st.cue}>{c}</Text></View>
              ))}
            </View>
          </View>
        )}
      </Modal>

      {/* More */}
      <Modal visible={moreFor != null} transparent animationType="slide" onRequestClose={() => setMoreFor(null)}>
        <Pressable style={st.scrim} onPress={() => setMoreFor(null)} />
        {moreEx && moreFor != null && (
          <View style={st.sheet}>
            <View style={st.grab} />
            <Text style={st.sheetH}>{exName(moreEx.id, plan)}</Text>
            {[
              { show: true, label: 'History and best sets', on: () => router.push({ pathname: '/exercise', params: { id: moreEx.id } }) },
              { show: true, label: notes[moreEx.id] ? 'Edit note' : 'Add a note', on: () => { setNoteText(notes[moreEx.id] || ''); setNoteFor(moreEx.id); } },
              { show: !!cfg && canEditTraining(profile) && !(entries[moreEx.id] || []).some((e) => e.done), label: 'Swap exercise', on: () => setSwapFor(moreFor) },
              { show: moreFor < day.x.length - 1 && !(morePair && morePair[1] === moreFor), label: morePair ? 'Stop superset' : 'Superset with next exercise', on: async () => setSupers(await toggleSuperset(day.t, moreFor)) },
              { show: moreEx.nSets > 1 && !moreEx.list[moreEx.nSets - 1]?.done, label: 'Remove last set', on: () => setExtra({ ...extra, [moreEx.id]: (extra[moreEx.id] || 0) - 1 }) },
            ].filter((o) => o.show).map((o, j) => (
              <Pressable key={o.label} accessibilityRole="button" onPress={() => { setMoreFor(null); o.on(); }} style={[st.optRow, j > 0 && st.hair]}>
                <Text style={st.optT}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Modal>

      {/* Note */}
      <Modal visible={!!noteFor} transparent animationType="fade" onRequestClose={() => setNoteFor(null)}>
        <Pressable style={st.scrim} onPress={() => setNoteFor(null)} />
        <View style={st.sheet}>
          <Text style={st.sheetH}>Note</Text>
          <TextInput value={noteText} onChangeText={setNoteText} autoFocus multiline placeholder="Seat on 4, grip just outside the rings…" placeholderTextColor={C.muted} style={st.noteIn} />
          <Pressable accessibilityRole="button" onPress={async () => { if (!noteFor) return; await saveNote(noteFor, noteText); setNotes({ ...notes, [noteFor]: noteText.trim() }); setNoteFor(null); }} style={[st.bigFinish, { marginTop: 14 }]}>
            <Text style={st.bigFinishT}>Save</Text>
          </Pressable>
        </View>
      </Modal>

      {/* Finish confirm (in the page, no system alert) */}
      <Modal visible={confirmEnd} transparent animationType="fade" onRequestClose={() => setConfirmEnd(false)}>
        <Pressable style={st.scrim} onPress={() => setConfirmEnd(false)} />
        <View style={st.sheet}>
          <Text style={st.sheetH}>Finish workout?</Text>
          <Text style={st.sheetS}>{doneAll.length} sets logged{(() => { const left = day.x.reduce((n, _, k) => n + calc(k).list.filter((e) => !e.done).length, 0); return left ? `, ${left} not done` : ''; })()}.</Text>
          <Pressable accessibilityRole="button" onPress={finish} style={[st.bigFinish, { marginTop: 18 }]}><Text style={st.bigFinishT}>Finish</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setConfirmEnd(false)} style={st.ghost}><Text style={st.ghostT}>Keep going</Text></Pressable>
        </View>
      </Modal>

      {swapFor != null && cfg && (
        <SwapSheet cfg={cfg} day={dayIdx} ex={swapFor} onClose={() => setSwapFor(null)}
          onPick={(to, hurts) => { track('exercise_swap', { to, hurts, where: 'workout' }); doSwap(applySwap(cfg, dayIdx, swapFor, to, hurts)); }}
          onReset={() => doSwap(resetSwap(cfg, dayIdx, swapFor))} />
      )}
    </SafeAreaView>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={st.statL}>{l}</Text>
      <Text style={st.statV} numberOfLines={1}>{v}</Text>
    </View>
  );
}

function Tick({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} hitSlop={8} onPress={onPress} style={[st.cTick, st.tick, on && { backgroundColor: C.green }]}>
      <CheckIcon color={on ? '#000' : '#5d6377'} size={15} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 6 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topT: { flex: 1, fontFamily: F.black, fontSize: 20, letterSpacing: -0.4, color: C.ink },
  finishBtn: { height: 40, paddingHorizontal: 20, borderRadius: 20, backgroundColor: C.green, justifyContent: 'center' },
  finishT: { fontFamily: F.bold, fontSize: 15, color: '#000' },
  stats: { marginHorizontal: 16, marginTop: 6, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20, backgroundColor: E.surface, borderWidth: 1, borderColor: E.hair, gap: 14 },
  progTrack: { height: 6, borderRadius: 3, backgroundColor: E.soft, overflow: 'hidden' },
  progFill: { height: 6, borderRadius: 3, backgroundColor: C.green },
  statL: { fontFamily: F.semi, fontSize: 12, color: E.faint },
  statV: { fontFamily: F.xbold, fontSize: 18, color: C.ink, fontVariant: ['tabular-nums'] },
  ex: { backgroundColor: E.surface, borderRadius: 22, borderWidth: 1, borderColor: E.hair, paddingTop: 16, paddingBottom: 14, overflow: 'hidden' },
  exDone: { borderColor: '#1d4a33' },
  exSub: { fontFamily: F.medium, fontSize: 13, color: E.faint, marginTop: 2 },
  doneDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  thumbWrap: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden', backgroundColor: E.soft },
  play: { position: 'absolute', right: 4, bottom: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center', paddingLeft: 1 },

  exHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  thumb: { width: 52, height: 52 },
  exName: { fontFamily: F.xbold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: C.ink },
  superT: { fontFamily: F.semi, fontSize: 12.5, color: C.red, marginTop: 2 },
  targetRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginHorizontal: 14, marginTop: 14, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#1a1d24' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  targetT: { flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.muted },
  note: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: '#f5c542', paddingHorizontal: 16, marginTop: 10 },
  hRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, marginTop: 14, height: 28 },
  h: { fontFamily: F.semi, fontSize: 11.5, letterSpacing: 0.6, color: C.muted },
  cSet: { width: 34, textAlign: 'center' },
  cPrev: { flex: 1, minWidth: 0, paddingLeft: 6 },
  cIn: { width: 66, marginHorizontal: 4, textAlign: 'center' },
  cTick: { width: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 54 },
  rowDone: { backgroundColor: '#123322' },
  setNo: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  prevT: { fontFamily: F.medium, fontSize: 14, color: C.muted, fontVariant: ['tabular-nums'] },
  val: { fontFamily: F.semi, fontSize: 15, color: C.ink, fontVariant: ['tabular-nums'] },
  link: { fontFamily: F.semi, fontSize: 14, color: C.muted, paddingRight: 8 },
  input: { height: 38, borderRadius: 10, backgroundColor: '#1a1d24', color: C.ink, fontFamily: F.bold, fontSize: 16, paddingHorizontal: 4, fontVariant: ['tabular-nums'] },
  inputDone: { backgroundColor: 'transparent', fontFamily: F.bold },
  tick: { height: 36, borderRadius: 10, backgroundColor: '#1a1d24' },
  addSet: { marginHorizontal: 14, marginTop: 8, height: 40, borderRadius: 12, backgroundColor: '#1a1d24', alignItems: 'center', justifyContent: 'center' },
  addSetT: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  feel: { marginHorizontal: 14, marginTop: 6, gap: 10 },
  feelH: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  feelRow: { flexDirection: 'row', gap: 8 },
  feelB: { flex: 1, height: 42, borderRadius: 12, backgroundColor: '#1a1d24', alignItems: 'center', justifyContent: 'center' },
  feelOn: { backgroundColor: '#ffffff', borderColor: '#ffffff' },
  feelT: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  jointRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: '#3a3f4d', alignItems: 'center', justifyContent: 'center' },
  jointT: { fontFamily: F.medium, fontSize: 14, color: C.ink },
  bigFinish: { height: 54, borderRadius: 27, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  bigFinishT: { fontFamily: F.bold, fontSize: 16, color: '#000' },
  ghost: { height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  ghostT: { fontFamily: F.semi, fontSize: 15, color: C.muted },
  restWrap: { position: 'absolute', left: 16, right: 16, bottom: 28 },
  restBar: { height: 62, borderRadius: 31, backgroundColor: '#1a1d24', borderWidth: 1, borderColor: '#262a34', overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,90,79,0.22)' },
  restBtn: { height: 44, minWidth: 52, paddingHorizontal: 12, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  restBtnT: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  restV: { flex: 1, textAlign: 'center', fontFamily: F.black, fontSize: 24, color: '#fff', fontVariant: ['tabular-nums'] },
  prBanner: { position: 'absolute', zIndex: 10, top: 56, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#a86400', borderRadius: 16, padding: 14, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  prK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' },
  prV: { fontFamily: F.black, fontSize: 16, color: '#fff' },
  acc: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingVertical: 8 },
  accBtn: { backgroundColor: C.navy, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 },
  accBtnText: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 40 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#262a34', marginBottom: 14 },
  sheetH: { fontFamily: F.black, fontSize: 21, color: C.ink, marginBottom: 6 },
  sheetS: { fontFamily: F.medium, fontSize: 15, color: C.muted },
  optRow: { paddingVertical: 18 },
  optT: { fontFamily: F.semi, fontSize: 17, color: C.ink },
  hair: { borderTopWidth: 1, borderTopColor: '#191c24' },
  cueN: { fontFamily: F.bold, fontSize: 15, color: C.red, width: 14 },
  cue: { flex: 1, fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: C.ink },
  noteIn: { minHeight: 110, borderRadius: 14, backgroundColor: '#1a1d24', padding: 14, fontFamily: F.medium, fontSize: 16, color: C.ink, textAlignVertical: 'top' },
  // Finish screen
  doneHero: { borderRadius: 24, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, padding: 22, gap: 8 },
  doneBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  doneK: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', color: '#7fe0ac' },
  doneH: { fontFamily: F.black, fontSize: 28, lineHeight: 32, color: '#fff', letterSpacing: -0.5 },
  doneGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  doneTile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 2 },
  doneV: { fontFamily: F.black, fontSize: 18, color: '#fff', fontVariant: ['tabular-nums'] },
  doneL: { fontFamily: F.bold, fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase', color: 'rgba(255,255,255,0.65)' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: C.red, borderRadius: 16, padding: 14 },
  streakT: { fontFamily: F.black, fontSize: 16, color: C.ink, flex: 1 },
  card: { borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 6 },
  cardK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2, color: C.muted, paddingTop: 12, paddingBottom: 4 },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  prIco: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#2a2110', alignItems: 'center', justifyContent: 'center' },
  prT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  prS: { fontFamily: F.medium, fontSize: 13, color: C.muted, marginTop: 2 },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
  sumT: { flex: 1, fontFamily: F.bold, fontSize: 15, color: C.ink },
  sumS: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  up: { fontFamily: F.bold, fontSize: 12, color: C.green, backgroundColor: '#123322', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: '#262a34' },
  shareT: { fontFamily: F.bold, fontSize: 16, color: C.ink },
});
