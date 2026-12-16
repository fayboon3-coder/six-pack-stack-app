/**
 * Lifting math for the workout logger and the progress tab. Pure functions, no phone or server calls
 * (tested in tests/lifts.test.ts).
 */
import { e1rm, repRange, type SetRec, type Suggestion } from './trend';

export type Feel = 'easy' | 'right' | 'hard' | 'fail';
export type Feedback = { date: string; feel: Feel; joints?: boolean; pump?: 'low' | 'good' | 'great' };
export type Session = { date: string; sets: SetRec[] };

const BARBELL = /bench|squat|deadlift|rdl|barbell|bb_|overhead_press|ohp|military|hip_thrust|pendlay|bent_over_row|good_morning/;
export const isBarbell = (id: string) => BARBELL.test(id) && !/db_|dumbbell|machine|smith|cable/.test(id);

/** Rest between sets, from the rep range: heavy sets get more. */
export function restFor(target: string): number {
  const r = repRange(target);
  const top = r ? r[1] : 10;
  return top <= 6 ? 180 : top <= 10 ? 120 : 90;
}

/** Warm-up sets before the first working set. Nothing under 65 lbs (just do a light set). */
export function warmups(work: number | null | undefined, barbell: boolean): { weight: number; reps: number }[] {
  const w = Number(work) || 0;
  if (w < 65) return [];
  const step = barbell ? 5 : w < 60 ? 2.5 : 5;
  const r = (n: number) => Math.max(barbell ? 45 : step, Math.round(n / step) * step);
  const out: { weight: number; reps: number }[] = [];
  if (barbell) out.push({ weight: 45, reps: 10 });
  for (const [p, reps] of [[0.5, 8], [0.7, 5], [0.85, 2]] as const) {
    const x = r(w * p);
    if (x < w && (!out.length || x > out[out.length - 1].weight)) out.push({ weight: x, reps });
  }
  return out;
}

/** Plates on each side of a 45 lb bar. Leftover weight that can't be made is returned too. */
export function plates(total: number, bar = 45): { each: number[]; left: number } {
  let side = Math.max(0, (Number(total) - bar) / 2);
  const each: number[] = [];
  for (const p of [45, 35, 25, 10, 5, 2.5]) {
    while (side >= p - 1e-9) { each.push(p); side -= p; }
  }
  return { each, left: Math.round(side * 2 * 10) / 10 };
}
export const platesLabel = (total: number) => {
  if (total <= 45) return 'Empty bar';
  const { each } = plates(total);
  const counts: Record<string, number> = {};
  each.forEach((p) => { counts[p] = (counts[p] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => Number(b[0]) - Number(a[0])).map(([p, n]) => (n > 1 ? `${n}×${p}` : p)).join(' + ') + ' a side';
};

export type Best = { w: number; r: number; e: number; repsAt: Record<number, number> };
/** All-time bests for one exercise: heaviest set, best estimated max, most reps at each weight. */
export function bestOf(sets: SetRec[]): Best {
  const b: Best = { w: 0, r: 0, e: 0, repsAt: {} };
  for (const s of sets) {
    const w = Number(s.weight) || 0, r = Number(s.reps) || 0;
    if (!r) continue;
    if (w > b.w || (w === b.w && r > b.r)) { b.w = w; b.r = r; }
    if (w) b.e = Math.max(b.e, e1rm(w, r));
    b.repsAt[w] = Math.max(b.repsAt[w] || 0, r);
  }
  return b;
}

export type PR = { kind: 'weight' | 'reps' | 'max'; label: string };
/** Is this set a personal record against every set before it? Only once there is history. */
export function prFor(best: Best | undefined, w: number, r: number): PR | null {
  if (!best || !r || (!best.w && !Object.keys(best.repsAt).length)) return null;
  if (w > 0 && w > best.w) return { kind: 'weight', label: `Heaviest ever: ${w} lbs` };
  const prevReps = best.repsAt[w] || 0;
  if (prevReps && r > prevReps) return { kind: 'reps', label: `Most reps at ${w ? `${w} lbs` : 'bodyweight'}: ${r}` };
  if (w > 0 && best.e && e1rm(w, r) > best.e) return { kind: 'max', label: `Strongest yet: about ${e1rm(w, r)} lbs max` };
  return null;
}

/** Best estimated max of each session, oldest first. */
export const sessionMaxes = (hist: Session[]) => hist.map((h) => Math.max(0, ...h.sets.map((s) => (Number(s.weight) ? e1rm(Number(s.weight), Number(s.reps) || 1) : 0))));

/**
 * Smart progression on top of double progression: how the last session felt changes today's target.
 * - Felt easy: add weight now (or a rep if it was a weight jump already).
 * - Felt hard, or too much: hold, or drop 10% so the next sessions climb again.
 * - Joints hurt: drop 10% and suggest a swap.
 * - Stalled 3 sessions in a row: a lighter day (90%), then push again.
 * Re-set weeks (4 and 8) keep the plain re-set target.
 */
export function smartTarget(base: Suggestion | null, opts: { target: string; fb?: Feedback | null; hist?: Session[]; week: number; lower?: boolean }): Suggestion & { swap?: boolean; extraSet?: boolean } | null {
  if (!base) return null;
  const { fb, hist = [], week, lower } = opts;
  const range = repRange(opts.target);
  if (!range || week === 4 || week === 8 || base.weight == null || base.tag === 'start') return base;
  const [lo] = range;
  const inc = lower ? 10 : base.weight < 30 ? 2.5 : 5;
  const step = base.weight < 30 ? 2.5 : 5;
  const down = (pct: number) => Math.max(step, Math.round((base.weight! * pct) / step) * step);

  if (fb?.joints) return { weight: down(0.9), reps: lo, tag: 'hold', note: 'Your joints were talking last time. 10% lighter, slow and clean. Swap it if it still hurts.', swap: true };
  if (fb?.feel === 'fail') return { weight: down(0.9), reps: lo, tag: 'hold', note: "Last time was too much. 10% lighter today, then we build back past it." };

  const maxes = sessionMaxes(hist).filter((n) => n > 0);
  if (maxes.length >= 3) {
    const [a, b, c] = maxes.slice(-3);
    if (c <= a && b <= a && fb?.feel !== 'easy') return { weight: down(0.9), reps: lo, tag: 'hold', note: 'Stuck for 3 sessions. A lighter day today, then you push past it next time.' };
  }
  if (fb?.feel === 'hard' && base.tag === 'up') return { weight: base.weight - inc, reps: Math.min(range[1], base.reps + 2), tag: 'reps', note: 'Last time was a grind. Same weight, own every rep before adding more.' };
  if (fb?.feel === 'easy' && base.tag !== 'up') return { weight: base.weight + inc, reps: lo, tag: 'up', note: `Last time felt easy. Add ${inc} lbs.`, extraSet: fb.pump === 'low' };
  if (fb?.feel === 'easy' && base.tag === 'up') return { ...base, extraSet: fb.pump === 'low' };
  return base;
}

/** Total weight moved: weight × reps over every set. */
export const volumeOf = (sets: { w: number; r: number }[]) => sets.reduce((n, s) => n + (Number(s.w) || 0) * (Number(s.r) || 0), 0);

/**
 * Strength score: how much stronger they are than when they started, across every lift with at least
 * 2 sessions (median % change of estimated max, so one fluke lift can't skew it). Null until there's data.
 */
export function strengthChange(byEx: Record<string, number[]>): { pct: number; lifts: number } | null {
  const ch = Object.values(byEx).filter((v) => v.length >= 2 && v[0] > 0).map((v) => (v[v.length - 1] - v[0]) / v[0]);
  if (!ch.length) return null;
  ch.sort((a, b) => a - b);
  const m = ch.length % 2 ? ch[(ch.length - 1) / 2] : (ch[ch.length / 2 - 1] + ch[ch.length / 2]) / 2;
  return { pct: Math.round(m * 100), lifts: ch.length };
}

/**
 * Real maintenance calories (what MacroFactor calls expenditure): average logged intake minus the energy
 * of the weight change over the same days. Needs 10+ days with food logged and a trend rate.
 */
export function maintenance(intake: { date: string; kcal: number }[], ratePerWeek: number | null): { kcal: number; days: number } | null {
  const days = intake.filter((d) => d.kcal >= 800);
  if (days.length < 10 || ratePerWeek == null) return null;
  const avg = days.reduce((n, d) => n + d.kcal, 0) / days.length;
  const kcal = Math.round((avg - (ratePerWeek * 3500) / 7) / 10) * 10;
  return kcal > 1000 && kcal < 6000 ? { kcal, days: days.length } : null;
}
