/**
 * Measured calorie burn: what a person's body actually uses, worked out from what they log and how
 * their trend weight moves. Pure math (tests in tests/expenditure.test.ts).
 *
 *   burn (kcal/day) = mean logged intake - trend slope (lb/day) x 3,500
 *
 * Same energy-balance idea MacroFactor describes publicly (its exact code is not published).
 * Sourced: the 3,500 kcal per lb rule's limits (Hall and Chow); trend smoothing (The Hacker's Diet,
 * already in trend.ts). OUR ASSUMPTIONS, to tune in Beta 1: the 800 kcal "logged day" line, the
 * 10 logged days of 14, and the 0% to 100% blend between day 7 and day 28.
 * Checked on 400 simulated users in the doc "Linea accuracy engine": median miss about 72 kcal at day 29.
 */
import { dayNum, ratePerWeek, type TrendPoint } from './trend';

export type DayIntake = { date: string; kcal: number };

export const KCAL_PER_LB = 3500;
/** A day with less than this logged is treated as not logged (an unfinished day would pull burn down). */
export const MIN_LOGGED_KCAL = 800;
export const MIN_LOGGED_DAYS = 10;
export const MIN_WEIGH_INS = 8;
export const WINDOW_DAYS = 14;

export type Burn =
  | { kind: 'need_data'; why: string; weighIns: number; loggedDays: number }
  | { kind: 'ok'; burn: number; intake: number; ratePerWeek: number; weighIns: number; loggedDays: number };

export function measuredBurn(series: TrendPoint[], intake: DayIntake[], today: string): Burn {
  const end = dayNum(today);
  const inWin = (d: string) => { const a = end - dayNum(d); return a >= 0 && a <= WINDOW_DAYS; };
  const weighIns = series.filter((p) => inWin(p.date)).length;
  const byDay = new Map<string, number>();
  for (const e of intake) if (inWin(e.date) && e.kcal >= MIN_LOGGED_KCAL) byDay.set(e.date, e.kcal);
  const loggedDays = byDay.size;
  const last = series[series.length - 1];
  if (!last || end - dayNum(last.date) > 3 || weighIns < MIN_WEIGH_INS) {
    return { kind: 'need_data', weighIns, loggedDays, why: 'Weigh in most mornings and your calorie burn can be measured.' };
  }
  if (loggedDays < MIN_LOGGED_DAYS) {
    return { kind: 'need_data', weighIns, loggedDays, why: `Log your food on ${MIN_LOGGED_DAYS} of the last ${WINDOW_DAYS + 1} days and your calorie burn can be measured.` };
  }
  const rate = ratePerWeek(series, WINDOW_DAYS);
  if (rate == null) return { kind: 'need_data', weighIns, loggedDays, why: 'A few more weigh-ins and your calorie burn can be measured.' };
  const mean = [...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size;
  // rate is lb a week; per day x 3,500 kcal = rate x 500.
  const burn = mean - (rate / 7) * KCAL_PER_LB;
  return { kind: 'ok', burn: Math.round(burn), intake: Math.round(mean), ratePerWeek: rate, weighIns, loggedDays };
}

/** How much to trust the measured number: 0 until day 7 of tracking, 1 from day 28. */
export function measuredShare(daysTracked: number): number {
  return Math.min(1, Math.max(0, (daysTracked - 7) / 21));
}

/** The burn the app uses: the day-one estimate fading into the measured number. */
export function burnUsed(dayOne: number, measured: Burn | null, daysTracked: number): number {
  if (!measured || measured.kind !== 'ok') return Math.round(dayOne);
  const s = measuredShare(daysTracked);
  return Math.round((1 - s) * dayOne + s * measured.burn);
}
