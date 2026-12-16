import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import type { Feedback, Session } from './lifts';
import { isoDate } from './logs';

/**
 * What the logger remembers on the phone: how each exercise felt last time, notes, superset pairs,
 * and body measurements. Set logs themselves still live in Supabase (workout_logs).
 */
const FB = 'sps:liftFeel';
const NOTES = 'sps:liftNotes';
const SUPER = 'sps:supersets';
const MEAS = 'sps:measure';
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

async function read<T>(k: string, d: T): Promise<T> { try { return { ...d, ...JSON.parse((await AsyncStorage.getItem(k)) || '{}') }; } catch { return d; } }
async function write(k: string, v: unknown) { try { await AsyncStorage.setItem(k, JSON.stringify(v)); } catch {} }

export async function readFeedback(): Promise<Record<string, Feedback>> { return read(FB, {} as Record<string, Feedback>); }
export async function saveFeedback(id: string, fb: Omit<Feedback, 'date'>) {
  const all = await readFeedback();
  all[id] = { ...fb, date: isoDate() };
  await write(FB, all);
}

export async function readNotes(): Promise<Record<string, string>> { return read(NOTES, {} as Record<string, string>); }
export async function saveNote(id: string, text: string) {
  const all = await readNotes();
  if (text.trim()) all[id] = text.trim(); else delete all[id];
  await write(NOTES, all);
}

/** Superset pairs per training day: { "Monday · Push": [[0,1],[3,4]] } (exercise indexes). */
export async function readSupersets(): Promise<Record<string, [number, number][]>> { return read(SUPER, {} as Record<string, [number, number][]>); }
export async function toggleSuperset(day: string, a: number) {
  const all = await readSupersets();
  const list = all[day] || [];
  const has = list.findIndex((p) => p[0] === a || p[1] === a);
  if (has >= 0) list.splice(has, 1); else list.push([a, a + 1]);
  all[day] = list;
  await write(SUPER, all);
  return list;
}

/* ---------------- Body measurements (inches) ---------------- */
export type Measure = { date: string; waist?: number; chest?: number; arms?: number; hips?: number; thighs?: number };
export const MEASURES: { k: keyof Omit<Measure, 'date'>; label: string; how: string }[] = [
  { k: 'waist', label: 'Waist', how: 'At your belly button, relaxed, after you breathe out' },
  { k: 'chest', label: 'Chest', how: 'Around the widest part, arms down' },
  { k: 'arms', label: 'Arms', how: 'Biggest part of the upper arm, flexed' },
  { k: 'hips', label: 'Hips', how: 'Widest part of your glutes' },
  { k: 'thighs', label: 'Thighs', how: 'Biggest part, just below the glutes' },
];
export async function readMeasures(): Promise<Measure[]> {
  if (DEMO) return [{ date: '2026-10-25', waist: 36.5, chest: 41, arms: 14.5 }, { date: '2026-11-15', waist: 35.25, chest: 41, arms: 14.75 }, { date: '2026-12-13', waist: 34.25, chest: 41.25, arms: 15 }];
  try { const v = JSON.parse((await AsyncStorage.getItem(MEAS)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export async function saveMeasure(m: Measure) {
  const all = (await readMeasures()).filter((x) => x.date !== m.date);
  all.push(m);
  all.sort((a, b) => a.date.localeCompare(b.date));
  await write(MEAS, all);
  return all;
}

/* ---------------- History ---------------- */
type Row = { exercise_id: string; set_no: number; weight: number | null; reps: number | null; logged_on: string };
const group = (rows: Row[]) => {
  const out: Record<string, Session[]> = {};
  for (const r of rows) {
    const list = (out[r.exercise_id] ||= []);
    let s = list[list.length - 1];
    if (!s || s.date !== r.logged_on) { s = { date: r.logged_on, sets: [] }; list.push(s); }
    s.sets[r.set_no - 1] = { weight: r.weight, reps: r.reps };
  }
  for (const k in out) out[k].forEach((s) => { s.sets = s.sets.filter(Boolean); });
  return out;
};

function demoRows(ids: string[]): Row[] {
  const rows: Row[] = [];
  ids.forEach((id, k) => {
    const base = k % 2 ? 45 : 125;
    for (let wk = 0; wk < 8; wk++) {
      const d = new Date(); d.setDate(d.getDate() - (8 - wk) * 7);
      const w = base + Math.floor(wk / 2) * 5;
      for (let s = 1; s <= 3; s++) rows.push({ exercise_id: id, set_no: s, weight: w, reps: 8 + ((wk + s) % 3), logged_on: isoDate(d) });
    }
  });
  return rows;
}

/** Every earlier session for these exercises, oldest first, grouped by day. */
export async function history(userId: string | undefined, ids: string[], before = isoDate()): Promise<Record<string, Session[]>> {
  if (!ids.length) return {};
  if (DEMO) return group(demoRows(ids).filter((r) => r.logged_on < before));
  if (!userId) return {};
  const { data } = await supabase.from('workout_logs').select('exercise_id,set_no,weight,reps,logged_on')
    .eq('user_id', userId).in('exercise_id', ids).lt('logged_on', before)
    .order('logged_on', { ascending: true }).order('set_no', { ascending: true }).limit(4000);
  return group((data as Row[]) || []);
}
