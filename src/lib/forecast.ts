/**
 * The Linea date engine. One formula for the Abs Forecast (web) and the app, so a person
 * sees the same date everywhere. Port of forecast/forecast.js in the funnel repo; the
 * research behind each number is in the doc "Abs Forecast formula and tracking".
 *
 * Pure functions only: no storage, no network, no React. Tests are in tests/forecast.test.ts.
 *
 * Sourced: planned pace of 0.5 to 1% of bodyweight a week (Helms 2014), loss slowing as weight
 * drops (Hall 2011), protein near 2 g per kg (Morton 2018).
 * Our assumptions, to be recalibrated from real check-ins: the 0.75% planned rate, every
 * adherence multiplier, the maintenance factors, the 25% deficit cap, the 1,500 kcal floor,
 * the settling-in week and the range widths.
 */

export type Goal = 'fat' | 'cut' | 'muscle' | 'recomp' | 'unsure';

export type ForecastInput = {
  goal?: Goal;
  /** Current weight in lb. */
  w0?: number;
  /** Lifting days a week, 0 to 7. */
  days?: number;
  /** Lifting progress: 0 heavier, 1 same, 2 not sure. Sets the width of the range only. */
  lifts?: number | null;
  /** Food tracking: 0 every day, 1 a few days a week, 2 not tracking. */
  eat?: number;
  /** Weekends: 0 same as weekdays, 1 a bit looser, 2 off the rails. */
  weekend?: number;
  /** Sex, age and height, when known (the app quiz has them; the web Abs Forecast does not). Switches maintenance to Mifflin-St Jeor. */
  body?: Body;
};

export type Body = { inches: number; age: number; male: boolean };

export type Split = 'full' | 'ul' | 'ulppl' | 'ppl';

export type Forecast = {
  goal: Goal;
  w0: number;
  /** Goal weight in lb (equals w0 when building muscle). */
  wg: number;
  lose: number;
  weeks: number;
  /** Plus or minus this many weeks around the date. */
  rng: number;
  /** Adherence factor: tracking multiplier times weekend multiplier. */
  A: number;
  maint: number;
  deficit: number;
  kcal: number;
  protein: number;
  lifts: number;
  days: number;
  split: Split;
};

export const TRACK = [0.9, 0.8, 0.65] as const;
export const WEEKEND = [1, 0.75, 0.5] as const;
export const MAINT: Record<number, number> = { 0: 13.75, 1: 13.75, 2: 13.75, 3: 14.25, 4: 14.75, 5: 15.25, 6: 15.75, 7: 15.75 };
/** Planned loss per week as a share of bodyweight. */
export const RATE = 0.0075;

/**
 * Activity factor by lifting days a week, for Mifflin-St Jeor. OUR ASSUMPTION, to be tuned against
 * measured expenditure in Beta 1 (published apps use 1.2 to 1.725; these sit inside that range and keep
 * the 185 lb, 4-day worked example within 1% of the old weight multiplier).
 */
export const ACTIVITY: Record<number, number> = { 0: 1.375, 1: 1.375, 2: 1.375, 3: 1.45, 4: 1.5, 5: 1.55, 6: 1.6, 7: 1.6 };

/** Mifflin-St Jeor resting burn in kcal a day: 10 kg + 6.25 cm - 5 age + 5 (men) or - 161 (women). */
export function mifflin(lb: number, inches: number, age: number, male: boolean): number {
  return 10 * lb * 0.45359237 + 6.25 * inches * 2.54 - 5 * age + (male ? 5 : -161);
}

/** True when a body record is complete and plausible enough to use. */
const usable = (b?: Body): b is Body => !!b && b.inches >= 48 && b.inches <= 90 && b.age >= 14 && b.age <= 90;

/**
 * Day-one maintenance in kcal. With sex, age and height: Mifflin-St Jeor times the activity factor.
 * Without them (the web forecast): the older weight multiplier.
 */
export function maintenanceFor(w0: number, days: number, body?: Body): number {
  const d = Math.min(7, Math.max(0, Math.round(days)));
  return usable(body) ? mifflin(w0, body.inches, body.age, body.male) * ACTIVITY[d] : w0 * MAINT[d];
}

const r50 = (x: number) => Math.round(x / 50) * 50;
const r5 = (x: number) => Math.round(x / 5) * 5;

/** Whole weeks to go from w0 to wg at weekly rate r and adherence A, plus one settling-in week. */
export function weeksFor(w0: number, wg: number, r: number, A: number): number {
  if (wg >= w0) return 0;
  return Math.round(1 + Math.log(w0 / wg) / -Math.log(1 - r * A));
}

export function compute(a: ForecastInput = {}): Forecast {
  const goal: Goal = a.goal || 'cut';
  const w0 = a.w0 || 180;
  const days = a.days == null ? 4 : a.days;
  const eat = a.eat == null ? 0 : a.eat;
  const wk = a.weekend == null ? 0 : a.weekend;
  const lifts = a.lifts;

  const base = { fat: 25, cut: 10, muscle: 0, recomp: 10, unsure: 10 }[goal];
  const lose = Math.min(base == null ? 10 : base, Math.round(w0 * 0.25));
  const r = goal === 'recomp' ? RATE / 2 : RATE;
  const wg = goal === 'muscle' ? w0 : w0 - lose;
  const A = TRACK[eat] * WEEKEND[wk];
  // Building muscle has no loss date: it shows a 12-week training start date.
  const weeks = goal === 'muscle' ? 12 : weeksFor(w0, wg, r, A);

  const maint = maintenanceFor(w0, days, a.body);
  let deficit: number;
  let target: number;
  if (goal === 'muscle') {
    deficit = -250;
    target = maint + 250;
  } else {
    // Never more than a quarter of maintenance, never below 1,500 kcal (1,200 for women, when we know).
    const floor = usable(a.body) && !a.body.male ? 1200 : 1500;
    deficit = Math.min((r * w0 * 3500) / 7, maint * 0.25);
    target = Math.max(floor, maint - deficit);
  }
  const kcal = r50(target);
  const protein = r5((goal === 'muscle' ? w0 : wg) * 0.9);

  const n = Math.min(days, 6);
  const split: Split = n <= 3 ? 'full' : n === 4 ? 'ul' : n === 5 ? 'ulppl' : 'ppl';
  const rng = lifts === 0 ? 1 : 2;

  return { goal, w0, wg, lose: w0 - wg, weeks, rng, A, maint: Math.round(maint), deficit: Math.round(deficit), kcal, protein, lifts: n, days, split };
}

/** The calendar date `weeks` from `from` (default today), at local midnight. */
export function dateAt(weeks: number, from: Date = new Date()): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + weeks * 7);
  return d;
}

/* ---------------- Re-forecast from real weigh-ins ---------------- */

/** The range shown around a re-forecast date: the date model runs early more often than late (see the accuracy engine doc). */
export const RANGE_EARLY = 1;
export const RANGE_LATE = 3;

/**
 * Weeks left to the goal, once there are real weigh-ins. The rate blends the plan with the
 * observed 14-day trend, weighted by `share` (0 = plan only, 1 = trend only; see `measuredShare`).
 * All rates are pounds lost per week, positive when losing. Null when the rate is not moving toward the goal.
 * The blend weights are OUR ASSUMPTION, to be tuned on real check-ins.
 */
export function reforecastWeeks(trend: number, goal: number, plannedRate: number, observedRate: number | null, share: number): number | null {
  const toGo = trend - goal;
  if (toGo <= 0.3) return 0;
  const s = Math.min(1, Math.max(0, share));
  const rate = observedRate == null ? plannedRate : (1 - s) * plannedRate + s * observedRate;
  if (!(rate > 0)) return null;
  const weeks = toGo / rate;
  return weeks > 104 ? null : weeks;
}
