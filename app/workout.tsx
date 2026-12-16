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
import { C, F } from '../src/lib/theme';
import { Button } from '../src/components/ui';
import { CheckIcon, FlameIcon, TrophyIcon, SwapIcon } from '../src/components/icons';
import { exercises, repsOf, setsFor, weekOf } from '../src/lib/program';
import { isoDate, lastSession, saveSet } from '../src/lib/logs';
import { isLocked } from '../src/lib/access';
import { getStreak } from '../src/lib/streak';
import RemindersCard from '../src/components/RemindersCard';
import { RoundBtn } from '../src/components/PageTitle';
import { CoachCard } from '../src/components/Coach';
import SwapSheet from '../src/components/SwapSheet';
import { exName } from '../src/lib/workoutMeta';
import FormVideo from '../src/components/FormVideo';
import { applySwap, resetSwap, type TrainCfg } from '../src/lib/training';
import { canEditTraining, saveTraining } from '../src/lib/trainingSave';
import { suggestFromLift, suggestNext, type SetRec } from '../src/lib/trend';
import { bestOf, isBarbell, platesLabel, prFor, restFor, smartTarget, volumeOf, warmups, type Feedback, type Feel, type Session } from '../src/lib/lifts';
import { history, readFeedback, readNotes, readSupersets, saveFeedback, saveNote, toggleSuperset } from '../src/lib/liftStore';
import { hasPermission } from '../src/lib/reminders';
import { health } from '../src/lib/health';
import { goBack } from '../src/lib/nav';

type Entry = { w: string; r: string; done: boolean; pr?: string };

const LOWER = /squat|deadlift|rdl|leg_press|lunge|hip_thrust|split/;
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';
/** Today's target: from their last session, or (first time) from the weight they told us they lift now. */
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
const FEELS: { k: Feel; label: string; sub: string }[] = [
  { k: 'easy', label: 'Easy', sub: '3+ reps left' },
  { k: 'right', label: 'Just right', sub: '1–2 left' },
  { k: 'hard', label: 'Hard', sub: 'Nothing left' },
  { k: 'fail', label: 'Too much', sub: 'Missed reps' },
];

export default function Workout() {
  const { d, i: i0 } = useLocalSearchParams<{ d: string; i?: string }>();
  const { plan, session, profile, refresh } = useAuth();
  const router = useRouter();
  const dayIdx = Number(d || 0);
  const day = plan?.train.d[dayIdx];
  const week = weekOf(plan?.train.s);
  const [i, setI] = useState(Math.max(0, Number(i0 || 0)));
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
  const [kb, setKb] = useState(false);
  const [pr, setPr] = useState('');
  const [prs, setPrs] = useState<{ id: string; label: string }[]>([]);
  const [finished, setFinished] = useState(false);
  const [streak, setStreak] = useState<{ weeks: number; workouts: number } | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const buzzed = useRef(false);
  const scroll = useRef<any>(null);

  useEffect(() => { if (isLocked(profile, week)) router.replace('/unlock'); }, [profile, week]);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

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

  // One clock for the workout time and the rest timer (from timestamps, so it's right after the phone sleeps).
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
          content: { title: 'Rest is up', body: 'Next set. Let\'s go.', sound: true },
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

  const ex = day?.x[i];
  const id = ex?.[0] || '';
  const info = ex ? exercises[id] : undefined;
  const lower = LOWER.test(id);
  const p0 = prev[id] || [];
  const myFb = fb[id] && fb[id].date < isoDate() ? fb[id] : null;
  const base = ex && plan ? targetFor(id, ex[1], p0, week, plan.train.cfg?.lifts) : null;
  const sug = ex ? smartTarget(base, { target: ex[1], fb: myFb, hist: hist[id], week, lower }) : null;
  const baseSets = ex && plan ? setsFor(ex[1], i, plan, week) + (sug?.extraSet ? 1 : 0) : 0;
  const nSets = Math.max(1, baseSets + (extra[id] || 0));
  const list = useMemo(() => {
    const cur = entries[id] || [];
    return Array.from({ length: nSets }, (_, k) => cur[k] || { w: '', r: '', done: false });
  }, [entries, id, nSets]);
  const best = useMemo(() => bestOf((hist[id] || []).flatMap((s) => s.sets)), [hist, id]);

  if (!plan || !day || !ex) return null;

  const pairOf = (k: number) => supers.find((p) => p[0] === k || p[1] === k);
  const pair = pairOf(i);
  const partner = pair ? (pair[0] === i ? pair[1] : pair[0]) : null;

  const setEntry = (exId: string, k: number, patch: Partial<Entry>, len = nSets) => {
    setEntries((all) => {
      const cur = Array.from({ length: Math.max(len, (all[exId] || []).length) }, (_, j) => (all[exId] || [])[j] || { w: '', r: '', done: false });
      cur[k] = { ...cur[k], ...patch };
      return { ...all, [exId]: cur };
    });
  };

  const tick = async (k: number) => {
    const e = list[k];
    Keyboard.dismiss();
    if (e.done) return setEntry(id, k, { done: false, pr: undefined });
    const p = p0[k];
    const w = e.w || (sug?.weight != null ? String(sug.weight) : p?.weight != null ? String(p.weight) : '');
    const r = e.r || (sug && hasReps(sug) ? String(sug.reps) : p?.reps != null ? String(p.reps) : '');
    // Personal record against every set ever, including earlier sets today.
    const todaySets = list.filter((x, j) => x.done && j !== k).map((x) => ({ weight: Number(x.w) || 0, reps: Number(x.r) || 0 }));
    const b = bestOf([...(hist[id] || []).flatMap((s) => s.sets), ...todaySets]);
    const got = (hist[id] || []).length ? prFor(b, Number(w) || 0, Number(r) || 0) : null;
    setEntry(id, k, { done: true, w, r, pr: got?.label });
    Haptics.impactAsync(got ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (got) {
      setPr(`${exName(id, plan)} · ${got.label}`);
      setPrs((all) => [...all.filter((x) => x.id !== id), { id, label: got.label }]);
      setTimeout(() => setPr(''), 4000);
    }
    // Supersets: go straight to the partner's next set; rest only after both.
    const allDone = list.every((x, j) => j === k || x.done);
    if (partner != null && pair && i === pair[0]) {
      const pid = day.x[partner][0];
      const pList = entries[pid] || [];
      if (!pList[k]?.done) { setI(partner); scroll.current?.scrollTo({ y: 0, animated: false }); }
    } else if (partner != null && pair && i === pair[1]) {
      const aid = day.x[pair[0]][0];
      const aList = entries[aid] || [];
      startRest(restFor(ex[1]));
      if (k + 1 < (aList.length || nSets) && !aList[k + 1]?.done) setI(pair[0]);
    } else if (!allDone || i < day.x.length - 1) {
      startRest(restFor(ex[1]));
    }
    if (session && !DEMO) {
      await saveSet({ user_id: session.user.id, logged_on: isoDate(), day_label: day.t, exercise_id: id, set_no: k + 1, weight: w ? Number(w) : null, reps: r ? Number(r) : null });
    }
  };

  const tickWarm = (k: number) => {
    const cur = [...(warm[id] || [])];
    cur[k] = !cur[k];
    setWarm({ ...warm, [id]: cur });
    if (cur[k]) { Haptics.selectionAsync().catch(() => {}); startRest(60); }
  };

  const setFeel = async (patch: { feel?: Feel; joints?: boolean }) => {
    const next = { ...felt[id], ...patch };
    setFelt({ ...felt, [id]: next });
    if (next.feel) await saveFeedback(id, { feel: next.feel, joints: !!next.joints });
    track('lift_feel', { feel: next.feel, joints: !!next.joints });
  };

  const cfg = plan.train.cfg as TrainCfg | undefined;
  const canSwap = !!cfg && canEditTraining(profile) && !(entries[id] || []).some((e) => e.done);
  const doSwap = async (next: TrainCfg) => {
    setSwapOpen(false);
    if (!session) return;
    await saveTraining(session.user.id, plan, profile, next);
    await refresh();
  };

  const nextUndone = list.findIndex((e) => !e.done);
  const allDone = nextUndone < 0;
  const elapsed = Math.floor((now - startedAt) / 1000);
  const last = i === day.x.length - 1;
  const workW = sug?.weight ?? Math.max(0, ...p0.map((s) => Number(s?.weight) || 0));
  const bar = isBarbell(id);
  const ups = warmups(workW, bar);
  const showWarm = i === 0 || (i === 1 && !lower && LOWER.test(day.x[0][0])) || bar;
  const warmShown = ups.length > 0 && showWarm && !!warmOpen[id];
  const doneAll = Object.values(entries).flat().filter((e) => e.done);
  const volume = volumeOf(doneAll.map((e) => ({ w: Number(e.w) || 0, r: Number(e.r) || 0 })));

  const finish = async () => {
    skipRest();
    setFinished(true);
    health.saveWorkout(new Date(startedAt), new Date()).catch(() => {});
    track('workout_done', { prs: prs.length, sets: doneAll.length });
    if (prs.length) askForRatingAfterWin('pr');
    if (session) setStreak(await getStreak(session.user.id, plan.train.d.length));
  };

  const dayName = (day.t.split('·')[1] || day.t).trim();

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
            <View style={st.doneBadge}><CheckIcon color="#fff" size={28} /></View>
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
          <CoachCard where="workout_done" title="Want me in your corner for the next 12 weeks?"
            body="Your plan in 48 hours, Sunday check-ins with me, and you can text me anytime on WhatsApp." />
          <Button title="Done" onPress={() => goBack(router, '/')} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const go = (n: number) => { Keyboard.dismiss(); setI(n); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const exit = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const nextName = !last ? exName(day.x[i + 1][0], plan) : '';
  const f = felt[id] || {};
  const tag = sug?.tag === 'up' ? '▲' : sug?.tag === 'hold' ? '=' : sug?.tag === 'start' ? '1' : '+1';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: C.bg }}>
      {!!pr && (
        <View style={st.prBanner} accessibilityLiveRegion="polite">
          <TrophyIcon color="#fff" size={22} />
          <View style={{ flex: 1 }}><Text style={st.prK}>New personal record</Text><Text style={st.prV}>{pr}</Text></View>
        </View>
      )}
      {/* Top bar: close, workout clock, progress, exercise list */}
      <View style={st.top}>
        <RoundBtn kind="close" label="Close workout" onPress={exit} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={st.topT} numberOfLines={1}>{dayName}</Text>
            <Text style={st.clock}>{mmss(elapsed)}</Text>
          </View>
          <View style={st.progress}>
            {day.x.map((x, k) => {
              const n = (entries[x[0]] || []).filter((e) => e.done).length;
              return <View key={k} style={[st.seg, { backgroundColor: k === i ? C.red : n > 0 ? C.navy : '#e3e6ee' }]} />;
            })}
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="All exercises" onPress={() => setListOpen(true)} hitSlop={6} style={st.listBtn}>
          <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" /></Svg>
        </Pressable>
      </View>

      <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 36, gap: 22 }} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
        <FormVideo id={info?.video} name={exName(id, plan)} target={`${nSets} sets · ${repsOf(ex[1])} reps`} cues={(info?.cues || []).slice(0, 3)} height={196} />

        {/* Name and actions */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.exNum}>Exercise {i + 1} of {day.x.length}</Text>
              <Text style={st.exName} accessibilityRole="header">{exName(id, plan)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={() => setMoreOpen(true)} hitSlop={8} style={st.more}>
              <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M5 12h.01M12 12h.01M19 12h.01" stroke={C.ink} strokeWidth={3.6} strokeLinecap="round" /></Svg>
            </Pressable>
          </View>
        </View>

        {partner != null && (
          <View style={st.superBand}>
            <Text style={st.superK}>SUPERSET</Text>
            <Text style={st.superT}>Alternate with {exName(day.x[partner][0], plan)}. Rest after both.</Text>
          </View>
        )}

        {/* Today's target */}
        {!!sug && (
          <View style={[st.target, sug.tag === 'up' && st.targetUp, (sug as any).swap && st.targetWarn]}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={st.targetK}>{sug.tag === 'up' ? 'GO UP TODAY' : "TODAY'S TARGET"}</Text>
              <Text style={st.targetV}>{sug.weight != null ? `${sug.weight} lbs × ${sug.reps}` : `${sug.reps} reps`}{sug.extraSet ? '  · +1 set' : ''}</Text>
              <Text style={st.targetN}>{sug.note}</Text>
              {bar && sug.weight != null && sug.weight > 45 && <Text style={st.plates}>Plates: {platesLabel(sug.weight)}</Text>}
            </View>
          </View>
        )}
        {!!notes[id] && (
          <Pressable onPress={() => { setNoteText(notes[id]); setNoteOpen(true); }} style={st.noteCard}>
            <Text style={st.noteK}>YOUR NOTE</Text>
            <Text style={st.noteT}>{notes[id]}</Text>
          </Pressable>
        )}

        {/* Warm-up */}
        {ups.length > 0 && showWarm && (
          <View style={st.table}>
            <Pressable accessibilityRole="button" onPress={() => setWarmOpen({ ...warmOpen, [id]: !warmShown })} style={st.warmHead}>
              <Text style={st.warmK}>Warm-up · {ups.length} sets</Text>
              <Text style={st.warmS}>{warmShown ? 'Hide' : 'Show'}</Text>
            </Pressable>
            {warmShown && ups.map((u, k) => {
              const on = !!(warm[id] || [])[k];
              return (
                <View key={k} style={[st.row, st.hair, on && st.rowDone]}>
                  <Text style={[st.setNo, { color: '#a86400' }]}>W</Text>
                  <Text style={[st.prevT, { flex: 1 }]}>{bar && u.weight > 45 ? platesLabel(u.weight) : u.weight === 45 && bar ? 'Empty bar' : ''}</Text>
                  <Text style={st.warmV}>{u.weight} × {u.reps}</Text>
                  <Tick on={on} onPress={() => tickWarm(k)} label={`Warm-up set ${k + 1}`} />
                </View>
              );
            })}
          </View>
        )}

        {/* Working sets */}
        <View style={st.table}>
          <View style={[st.row, st.headRow]}>
            <Text style={[st.h, { width: 30 }]}>SET</Text>
            <Text style={[st.h, { flex: 1 }]}>PREVIOUS</Text>
            <Text style={[st.h, { width: 76, textAlign: 'center' }]}>LBS</Text>
            <Text style={[st.h, { width: 62, textAlign: 'center' }]}>REPS</Text>
            <View style={{ width: 48 }} />
          </View>
          {list.map((e, k) => {
            const p = p0[k];
            const active = k === nextUndone;
            const wPh = sug?.weight != null ? String(sug.weight) : p?.weight != null ? String(p.weight) : '–';
            const rPh = sug && hasReps(sug) ? String(sug.reps) : p?.reps != null ? String(p.reps) : '–';
            return (
              <View key={k} style={[st.row, st.hair, e.done && st.rowDone, active && st.rowActive]}>
                <Text style={[st.setNo, { width: 30 }]}>{k + 1}</Text>
                <Pressable style={{ flex: 1, minWidth: 0 }} disabled={!p || e.done} onPress={() => setEntry(id, k, { w: p?.weight != null ? String(p.weight) : '', r: p?.reps != null ? String(p.reps) : '' })} accessibilityLabel="Use last time's numbers">
                  <Text style={st.prevT} numberOfLines={1}>{p ? `${p.weight ?? 'BW'} × ${p.reps ?? '–'}` : '—'}</Text>
                  {!!e.pr && <Text style={st.prTag} numberOfLines={1}>🏆 PR</Text>}
                </Pressable>
                <TextInput value={e.w} editable={!e.done} onChangeText={(t) => setEntry(id, k, { w: t.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad"
                  placeholder={wPh} placeholderTextColor="#141c3359" returnKeyType="done" inputAccessoryViewID={ACC} selectTextOnFocus
                  accessibilityLabel={`Set ${k + 1} weight in pounds`} style={[st.input, { width: 76 }, e.done && st.inputDone]} />
                <TextInput value={e.r} editable={!e.done} onChangeText={(t) => setEntry(id, k, { r: t.replace(/\D/g, '') })} keyboardType="number-pad"
                  placeholder={rPh} placeholderTextColor="#141c3359" returnKeyType="done" inputAccessoryViewID={ACC} selectTextOnFocus
                  accessibilityLabel={`Set ${k + 1} reps`} style={[st.input, { width: 62 }, e.done && st.inputDone]} />
                <Tick on={e.done} onPress={() => tick(k)} label={`Complete set ${k + 1}`} big />
              </View>
            );
          })}
          <View style={[st.row, st.hair, { justifyContent: 'center', gap: 10 }]}>
            <Pressable accessibilityRole="button" onPress={() => setExtra({ ...extra, [id]: (extra[id] || 0) + 1 })} style={st.addSet}><Text style={st.addSetT}>+ Add set</Text></Pressable>
          </View>
        </View>

        {/* How it felt: drives next time's target */}
        {allDone && (
          <View style={st.feel}>
            <Text style={st.feelH}>How did that feel?</Text>
            <Text style={st.feelS}>One tap. It sets next time's weight.</Text>
            <View style={st.feelGrid}>
              {FEELS.map((x) => (
                <Pressable key={x.k} accessibilityRole="radio" accessibilityState={{ selected: f.feel === x.k }} onPress={() => setFeel({ feel: x.k })} style={[st.feelB, f.feel === x.k && st.feelOn]}>
                  <Text style={[st.feelT, f.feel === x.k && { color: '#fff' }]}>{x.label}</Text>
                  <Text style={[st.feelSub, f.feel === x.k && { color: 'rgba(255,255,255,0.75)' }]}>{x.sub}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!f.joints }} onPress={() => setFeel({ joints: !f.joints, feel: f.feel || 'right' })} style={st.jointRow}>
              <View style={[st.box, f.joints && { backgroundColor: C.red, borderColor: C.red }]}>{f.joints && <CheckIcon color="#fff" size={13} />}</View>
              <Text style={st.jointT}>My joints hurt</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      {Platform.OS === 'ios' && (
        <InputAccessoryView nativeID={ACC}>
          <View style={st.acc}>
            <Text style={st.accText} numberOfLines={1}>{exName(id, plan)}</Text>
            <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} hitSlop={10} style={st.accBtn}><Text style={st.accBtnText}>Done</Text></Pressable>
          </View>
        </InputAccessoryView>
      )}

      {/* Footer: rest timer while resting, otherwise next exercise */}
      {!kb && (
        <View style={st.footer}>
          {restUntil ? (
            <View style={st.restBar}>
              <View style={[st.restFill, { width: `${Math.max(0, Math.min(100, (restLeft / Math.max(1, restTotal)) * 100))}%` }]} />
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds less" onPress={() => changeRest(-15)} style={st.restBtn}><Text style={st.restBtnT}>−15</Text></Pressable>
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Text style={st.restK}>REST</Text>
                <Text style={st.restV}>{mmss(restLeft)}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="15 seconds more" onPress={() => changeRest(15)} style={st.restBtn}><Text style={st.restBtnT}>+15</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={skipRest} style={[st.restBtn, { backgroundColor: '#fff' }]}><Text style={[st.restBtnT, { color: C.ink }]}>Skip</Text></Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {i > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Previous exercise" onPress={() => go(i - 1)} style={st.prevBtn}>
                  <Svg width={20} height={20} viewBox="0 0 24 24"><Path d="M15 5l-7 7 7 7" stroke={C.ink} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" onPress={() => (last ? finish() : go(i + 1))} style={({ pressed }) => [st.next, allDone && st.nextReady, pressed && { opacity: 0.9 }]}>
                <Text style={st.nextT} numberOfLines={1}>{last ? 'Finish workout' : `Next: ${nextName}`}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {swapOpen && cfg && (
        <SwapSheet cfg={cfg} day={dayIdx} ex={i} onClose={() => setSwapOpen(false)}
          onPick={(to, hurts) => { track('exercise_swap', { to, hurts, where: 'workout' }); doSwap(applySwap(cfg, dayIdx, i, to, hurts)); }}
          onReset={() => doSwap(resetSwap(cfg, dayIdx, i))} />
      )}

      {/* Every exercise at a glance */}
      <Modal visible={listOpen} transparent animationType="slide" onRequestClose={() => setListOpen(false)}>
        <Pressable style={st.scrim} onPress={() => setListOpen(false)} />
        <View style={st.sheet}>
          <View style={st.grab} />
          <Text style={st.sheetH}>{dayName}</Text>
          <ScrollView style={{ maxHeight: 460 }}>
            {day.x.map((x, k) => {
              const n = (entries[x[0]] || []).filter((e) => e.done).length;
              const total = Math.max(1, setsFor(x[1], k, plan, week) + (extra[x[0]] || 0));
              const linked = supers.some((p) => p[0] === k);
              return (
                <View key={k}>
                  <Pressable accessibilityRole="button" onPress={() => { setListOpen(false); go(k); }} style={[st.sheetRow, k === i && { backgroundColor: '#f1f3f7' }]}>
                    <View style={[st.sheetNum, n >= total && { backgroundColor: C.green }]}>
                      {n >= total ? <CheckIcon color="#fff" size={14} /> : <Text style={st.sheetNumT}>{k + 1}</Text>}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.sumT} numberOfLines={1}>{exName(x[0], plan)}</Text>
                      <Text style={st.sumS}>{n}/{total} sets · {repsOf(x[1])} reps</Text>
                    </View>
                  </Pressable>
                  {linked && <Text style={st.linkT}>⇅ superset</Text>}
                </View>
              );
            })}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => { setListOpen(false); finish(); }} style={[st.next, { marginTop: 12 }]}><Text style={st.nextT}>Finish workout</Text></Pressable>
        </View>
      </Modal>

      {/* More: everything that isn't needed every set */}
      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={() => setMoreOpen(false)}>
        <Pressable style={st.scrim} onPress={() => setMoreOpen(false)} />
        <View style={st.sheet}>
          <View style={st.grab} />
          <Text style={st.sheetH}>{exName(id, plan)}</Text>
          {[
            { show: true, label: 'History and best sets', on: () => router.push({ pathname: '/exercise', params: { id } }) },
            { show: true, label: notes[id] ? 'Edit note' : 'Add a note', on: () => { setNoteText(notes[id] || ''); setNoteOpen(true); } },
            { show: canSwap, label: 'Swap exercise', on: () => setSwapOpen(true) },
            { show: !last && !(pair && pair[1] === i), label: pair ? 'Stop superset' : `Superset with ${!last ? exName(day.x[i + 1][0], plan) : ''}`, on: async () => setSupers(await toggleSuperset(day.t, i)) },
            { show: nSets > 1 && !list[nSets - 1]?.done, label: 'Remove last set', on: () => setExtra({ ...extra, [id]: (extra[id] || 0) - 1 }) },
          ].filter((o) => o.show).map((o, k) => (
            <Pressable key={o.label} accessibilityRole="button" onPress={() => { setMoreOpen(false); o.on(); }} style={[st.optRow, k > 0 && st.hair]}>
              <Text style={st.optT}>{o.label}</Text>
              <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M9 5l7 7-7 7" stroke={C.muted} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </Pressable>
          ))}
        </View>
      </Modal>

      {/* Note */}
      <Modal visible={noteOpen} transparent animationType="fade" onRequestClose={() => setNoteOpen(false)}>
        <Pressable style={st.scrim} onPress={() => setNoteOpen(false)} />
        <View style={[st.sheet, { paddingBottom: 30 }]}>
          <Text style={st.sheetH}>Note for {exName(id, plan)}</Text>
          <TextInput value={noteText} onChangeText={setNoteText} autoFocus multiline placeholder="Seat on 4, grip just outside the rings…" placeholderTextColor={C.muted} style={st.noteIn} />
          <Pressable accessibilityRole="button" onPress={async () => { await saveNote(id, noteText); setNotes({ ...notes, [id]: noteText.trim() }); setNoteOpen(false); }} style={[st.next, { marginTop: 12 }]}>
            <Text style={st.nextT}>Save note</Text>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Chip({ label, onPress, icon, on }: { label: string; onPress: () => void; icon?: React.ReactNode; on?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={4} style={[st.chip, on && { backgroundColor: C.navy, borderColor: C.navy }]}>
      {icon}<Text style={[st.chipT, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function Tick({ on, onPress, label, big }: { on: boolean; onPress: () => void; label: string; big?: boolean }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} hitSlop={6} onPress={onPress}
      style={[st.tick, big && { width: 48, height: 44 }, on && { backgroundColor: C.green, borderColor: C.green }]}>
      <CheckIcon color={on ? '#fff' : '#9aa1b5'} size={big ? 18 : 15} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16 },
  topT: { fontFamily: F.xbold, fontSize: 15, color: C.ink, flex: 1 },
  clock: { fontFamily: F.bold, fontSize: 14, color: C.muted, fontVariant: ['tabular-nums'] },
  progress: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 5, borderRadius: 3 },
  listBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  exNum: { fontFamily: F.semi, fontSize: 13, color: C.muted, marginBottom: 4 },
  more: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  optRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 18, paddingHorizontal: 4 },
  optT: { fontFamily: F.semi, fontSize: 17, color: C.ink },
  jointRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: '#c9ced9', alignItems: 'center', justifyContent: 'center' },
  jointT: { fontFamily: F.semi, fontSize: 15, color: C.ink },
  exName: { fontFamily: F.black, fontSize: 24, lineHeight: 29, letterSpacing: -0.6, color: C.ink },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: '#dfe2ea', backgroundColor: C.bg },
  chipT: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  superBand: { borderRadius: 14, backgroundColor: '#eef1f8', paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
  superK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: C.red },
  superT: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  target: { flexDirection: 'row', paddingVertical: 18, paddingHorizontal: 20, borderRadius: 22, backgroundColor: C.card },
  targetUp: { backgroundColor: '#e9f6ef' },
  targetWarn: { backgroundColor: '#fff6e8' },
  tagDot: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  tagT: { fontFamily: F.black, fontSize: 14, color: '#fff' },
  targetK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.3, color: C.muted },
  targetV: { fontFamily: F.black, fontSize: 26, letterSpacing: -0.6, color: C.ink },
  targetN: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: C.muted },
  plates: { fontFamily: F.semi, fontSize: 13, color: C.muted, marginTop: 4 },
  noteCard: { borderRadius: 16, backgroundColor: '#fff8e6', borderWidth: 1, borderColor: '#f0deb0', padding: 14, gap: 2 },
  noteK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.2, color: '#a86400' },
  noteT: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: C.ink },
  coachNote: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.muted },
  table: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, borderRadius: 22, overflow: 'hidden' },
  warmHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 },
  warmK: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  warmS: { fontFamily: F.semi, fontSize: 14, color: C.muted },
  warmV: { fontFamily: F.bold, fontSize: 16, color: C.ink, fontVariant: ['tabular-nums'], marginRight: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 68 },
  headRow: { minHeight: 44 },
  hair: { borderTopWidth: 1, borderTopColor: '#eceef3' },
  rowDone: { backgroundColor: '#eef8f2' },
  rowActive: { backgroundColor: '#fbfbfd' },
  h: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, color: C.muted },
  setNo: { fontFamily: F.black, fontSize: 17, color: C.ink, textAlign: 'center', width: 30 },
  prevT: { fontFamily: F.semi, fontSize: 14, color: C.muted, fontVariant: ['tabular-nums'] },
  prTag: { fontFamily: F.bold, fontSize: 11, color: '#a86400', marginTop: 2 },
  input: { height: 44, borderRadius: 12, backgroundColor: C.card, color: C.ink, fontFamily: F.black, fontSize: 18, textAlign: 'center', paddingHorizontal: 4, fontVariant: ['tabular-nums'] },
  inputDone: { backgroundColor: 'transparent' },
  tick: { width: 40, height: 38, borderRadius: 12, borderWidth: 1.5, borderColor: '#d5d9e3', alignItems: 'center', justifyContent: 'center' },
  addSet: { paddingVertical: 12, paddingHorizontal: 12 },
  addSetT: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  bestLine: { fontFamily: F.semi, fontSize: 13, color: C.muted, textAlign: 'center' },
  feel: { borderRadius: 22, backgroundColor: C.card, padding: 20, gap: 10 },
  feelH: { fontFamily: F.black, fontSize: 21, color: C.ink },
  feelS: { fontFamily: F.medium, fontSize: 14, color: C.muted },
  feelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  feelB: { width: '46%', flexGrow: 1, borderRadius: 16, backgroundColor: C.bg, paddingVertical: 16, paddingHorizontal: 16 },
  feelOn: { backgroundColor: C.navy, borderColor: C.navy },
  feelT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  feelSub: { fontFamily: F.medium, fontSize: 12, color: C.muted, marginTop: 2 },
  pill: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: '#dfe2ea', justifyContent: 'center', backgroundColor: C.bg },
  pillOn: { backgroundColor: C.navy, borderColor: C.navy },
  pillT: { fontFamily: F.bold, fontSize: 14, color: C.ink },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10, backgroundColor: C.bg },
  next: { flex: 1, height: 56, borderRadius: 28, backgroundColor: C.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  nextReady: { backgroundColor: C.red },
  nextT: { fontFamily: F.bold, fontSize: 17, color: '#fff' },
  prevBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  restBar: { height: 64, borderRadius: 32, backgroundColor: C.navy, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 6 },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.12)' },
  restBtn: { height: 44, minWidth: 52, paddingHorizontal: 12, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  restBtnT: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  restK: { fontFamily: F.bold, fontSize: 10, letterSpacing: 1.4, color: 'rgba(255,255,255,0.65)' },
  restV: { fontFamily: F.black, fontSize: 24, color: '#fff', fontVariant: ['tabular-nums'] },
  prBanner: { position: 'absolute', zIndex: 10, top: 56, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#a86400', borderRadius: 18, padding: 14, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  prK: { fontFamily: F.xbold, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.85)' },
  prV: { fontFamily: F.black, fontSize: 16, color: '#fff' },
  acc: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingVertical: 8 },
  accText: { fontFamily: F.xbold, fontSize: 13, color: C.ink, flex: 1 },
  accBtn: { backgroundColor: C.navy, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 },
  accBtnText: { fontFamily: F.black, fontSize: 14, color: '#fff' },
  scrim: { flex: 1, backgroundColor: 'rgba(10,14,30,0.45)' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 40 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#d5d9e3', marginBottom: 12 },
  sheetH: { fontFamily: F.black, fontSize: 22, color: C.ink, marginBottom: 10 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 14 },
  sheetNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  sheetNumT: { fontFamily: F.xbold, fontSize: 14, color: C.ink },
  linkT: { fontFamily: F.bold, fontSize: 12, color: C.red, marginLeft: 52, marginTop: -6, marginBottom: 2 },
  noteIn: { minHeight: 110, borderRadius: 16, backgroundColor: C.card, padding: 14, fontFamily: F.medium, fontSize: 16, color: C.ink, textAlignVertical: 'top' },
  doneHero: { borderRadius: 26, backgroundColor: C.navy, padding: 22, gap: 8 },
  doneBadge: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  doneK: { fontFamily: F.xbold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', color: '#7fe0ac' },
  doneH: { fontFamily: F.black, fontSize: 30, lineHeight: 34, color: '#fff', letterSpacing: -0.5 },
  doneGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  doneTile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  doneV: { fontFamily: F.black, fontSize: 19, color: '#fff', fontVariant: ['tabular-nums'] },
  doneL: { fontFamily: F.bold, fontSize: 10, letterSpacing: 0.8, textTransform: 'uppercase', color: 'rgba(255,255,255,0.65)' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: C.red, borderRadius: 16, padding: 14 },
  streakT: { fontFamily: F.black, fontSize: 16, color: C.ink, flex: 1 },
  card: { borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 16, paddingVertical: 6 },
  cardK: { fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2, color: C.muted, paddingTop: 10, paddingBottom: 4 },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  prIco: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff3da', alignItems: 'center', justifyContent: 'center' },
  prT: { fontFamily: F.bold, fontSize: 15, color: C.ink },
  prS: { fontFamily: F.medium, fontSize: 13, color: C.muted, marginTop: 2 },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  sumT: { flex: 1, fontFamily: F.bold, fontSize: 15, color: C.ink },
  sumS: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  up: { fontFamily: F.bold, fontSize: 12, color: C.green, backgroundColor: '#e7f6ee', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: '#dfe2ea' },
  shareT: { fontFamily: F.bold, fontSize: 16, color: C.ink },
});
