import { describe, expect, it } from 'vitest';
import { burnUsed, measuredBurn, measuredShare, MIN_LOGGED_KCAL, type DayIntake } from '../src/lib/expenditure';
import { trendSeries } from '../src/lib/trend';

const iso = (start: string, k: number) => { const d = new Date(start + 'T12:00:00'); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
const START = '2026-11-01';
/** `n` daily weigh-ins falling `lbPerWeek` a week from `w0`. */
const weighIns = (n: number, w0: number, lbPerWeek: number) => Array.from({ length: n }, (_, k) => ({ date: iso(START, k), w: w0 - (k * lbPerWeek) / 7 }));
const intake = (from: number, n: number, kcal: number): DayIntake[] => Array.from({ length: n }, (_, k) => ({ date: iso(START, from + k), kcal }));

describe('measured burn', () => {
  const n = 60;
  const today = iso(START, n - 1);

  it('works out burn = intake + 500 for a steady 1 lb a week loss', () => {
    const s = trendSeries(weighIns(n, 200, 1));
    const b = measuredBurn(s, intake(n - 15, 15, 2000), today);
    expect(b.kind).toBe('ok');
    if (b.kind === 'ok') {
      expect(b.intake).toBe(2000);
      expect(b.ratePerWeek).toBeLessThan(-0.95);
      expect(b.ratePerWeek).toBeGreaterThan(-1.05);
      expect(Math.abs(b.burn - 2500)).toBeLessThan(40);
    }
  });

  it('says burn equals intake when weight is flat', () => {
    const s = trendSeries(weighIns(n, 180, 0));
    const b = measuredBurn(s, intake(n - 15, 15, 2600), today);
    expect(b.kind === 'ok' && b.burn).toBe(2600);
  });

  it('under-logging pulls the burn estimate down by the same amount', () => {
    const s = trendSeries(weighIns(n, 200, 1));
    const full = measuredBurn(s, intake(n - 15, 15, 2000), today);
    const low = measuredBurn(s, intake(n - 15, 15, 1800), today);
    expect(full.kind === 'ok' && low.kind === 'ok' && full.burn - low.burn).toBe(200);
  });

  it('waits when fewer than 10 days are logged, and says how many it has', () => {
    const s = trendSeries(weighIns(n, 200, 1));
    const b = measuredBurn(s, intake(n - 9, 9, 2000), today);
    expect(b.kind).toBe('need_data');
    if (b.kind === 'need_data') { expect(b.loggedDays).toBe(9); expect(b.why).toMatch(/10 of the last 15/); }
  });

  it('does not count a day below the logged-day line', () => {
    const s = trendSeries(weighIns(n, 200, 1));
    const days = [...intake(n - 15, 10, 2000), ...intake(n - 5, 5, MIN_LOGGED_KCAL - 1)];
    const b = measuredBurn(s, days, today);
    expect(b.kind === 'ok' && b.loggedDays).toBe(10);
    expect(b.kind === 'ok' && b.intake).toBe(2000);
  });

  it('waits when there are too few weigh-ins or the last one is stale', () => {
    const sparse = trendSeries(weighIns(n, 200, 1).filter((_, k) => k % 3 === 0 || k < n - 15));
    expect(measuredBurn(sparse, intake(n - 15, 15, 2000), today).kind).toBe('need_data');
    const stale = trendSeries(weighIns(n - 6, 200, 1));
    expect(measuredBurn(stale, intake(n - 15, 15, 2000), today).kind).toBe('need_data');
  });
});

describe('blending the day-one estimate into the measured number', () => {
  it('trusts nothing before day 7 and everything from day 28', () => {
    expect(measuredShare(0)).toBe(0);
    expect(measuredShare(7)).toBe(0);
    expect(measuredShare(17.5)).toBeCloseTo(0.5, 5);
    expect(measuredShare(28)).toBe(1);
    expect(measuredShare(90)).toBe(1);
  });
  it('uses the day-one number until a measurement exists', () => {
    expect(burnUsed(2700, null, 40)).toBe(2700);
    expect(burnUsed(2700, { kind: 'need_data', why: '', weighIns: 3, loggedDays: 2 }, 40)).toBe(2700);
  });
  it('moves halfway at day 17.5 and fully at day 28', () => {
    const m = { kind: 'ok' as const, burn: 2500, intake: 2000, ratePerWeek: -1, weighIns: 14, loggedDays: 14 };
    expect(burnUsed(2700, m, 17.5)).toBe(2600);
    expect(burnUsed(2700, m, 28)).toBe(2500);
    expect(burnUsed(2700, m, 3)).toBe(2700);
  });
});
