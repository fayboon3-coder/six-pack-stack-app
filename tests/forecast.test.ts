import { describe, expect, it } from 'vitest';
import { ACTIVITY, RANGE_EARLY, RANGE_LATE, RATE, compute, dateAt, maintenanceFor, mifflin, reforecastWeeks, weeksFor } from '../src/lib/forecast';

// The worked example in the doc "Abs Forecast formula and tracking":
// 185 lb to 175 lb, lifting 4 days, tracking every day, looser weekends.
const sample = { goal: 'cut' as const, w0: 185, days: 4, lifts: 0, eat: 0, weekend: 1 };

describe('date engine', () => {
  it('matches the worked example: 12 weeks, 2,050 calories, 160 g protein', () => {
    const f = compute(sample);
    expect(f.weeks).toBe(12);
    expect(f.kcal).toBe(2050);
    expect(f.protein).toBe(160);
    expect(f.maint).toBe(2729);
    expect(f.wg).toBe(175);
    expect(f.lose).toBe(10);
  });

  it('turns 12 weeks from Dec 18, 2026 into Mar 12, 2027', () => {
    const d = dateAt(12, new Date(2026, 11, 18));
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 2, 12]);
  });

  it('moves the date with the answers, as the doc says', () => {
    const wk = (eat: number, weekend: number) => compute({ ...sample, eat, weekend }).weeks;
    expect(wk(0, 0)).toBe(9); // daily tracking, weekends the same
    expect(wk(0, 1)).toBe(12); // daily, looser weekends
    expect(wk(1, 1)).toBe(13); // a few days, looser weekends
    expect(wk(2, 2)).toBe(24); // not tracking, off the rails
  });

  it('adherence is tracking times weekend', () => {
    expect(compute({ ...sample, eat: 0, weekend: 1 }).A).toBeCloseTo(0.675, 6);
  });

  it('is monotonic: worse habits never bring the date closer', () => {
    for (const eat of [0, 1, 2]) {
      for (const weekend of [0, 1, 2]) {
        const here = compute({ ...sample, eat, weekend }).weeks;
        if (eat < 2) expect(compute({ ...sample, eat: eat + 1, weekend }).weeks).toBeGreaterThanOrEqual(here);
        if (weekend < 2) expect(compute({ ...sample, eat, weekend: weekend + 1 }).weeks).toBeGreaterThanOrEqual(here);
      }
    }
  });

  it('build muscle shows a 12-week training start date, a small surplus and protein from current weight', () => {
    const f = compute({ ...sample, goal: 'muscle' });
    expect(f.weeks).toBe(12);
    expect(f.wg).toBe(185);
    expect(f.lose).toBe(0);
    expect(f.deficit).toBe(-250);
    expect(f.kcal).toBe(3000);
    expect(f.protein).toBe(165);
  });

  it('lose fat and build muscle paces at half rate, so the date is later', () => {
    const cut = compute(sample);
    const both = compute({ ...sample, goal: 'recomp' });
    expect(both.weeks).toBeGreaterThan(cut.weeks);
    expect(both.weeks).toBe(23);
    expect(both.kcal).toBe(2400);
    expect(both.protein).toBe(160);
  });

  it('not sure is treated as losing the last 10 lb', () => {
    expect(compute({ ...sample, goal: 'unsure' })).toEqual({ ...compute(sample), goal: 'unsure' });
  });

  it('a lot of fat is 25 lb, never more than a quarter of bodyweight', () => {
    expect(compute({ ...sample, goal: 'fat' }).lose).toBe(25);
    expect(compute({ ...sample, goal: 'fat', w0: 80 }).lose).toBe(20);
  });

  it('never goes below 1,500 calories', () => {
    expect(compute({ goal: 'cut', w0: 120, days: 0, eat: 0, weekend: 0 }).kcal).toBe(1500);
  });

  it('never cuts more than 25% of maintenance', () => {
    const f = compute({ ...sample, w0: 300 });
    expect(f.deficit).toBeLessThanOrEqual(Math.round(f.maint * 0.25));
  });

  it('has no date when the goal weight is not below the current weight', () => {
    expect(weeksFor(170, 175, RATE, 0.9)).toBe(0);
    expect(weeksFor(175, 175, RATE, 0.9)).toBe(0);
  });

  it('the range is one week if lifts are going up, two otherwise', () => {
    expect(compute({ ...sample, lifts: 0 }).rng).toBe(1);
    expect(compute({ ...sample, lifts: 1 }).rng).toBe(2);
    expect(compute({ ...sample, lifts: 2 }).rng).toBe(2);
    expect(compute({ ...sample, lifts: null }).rng).toBe(2);
  });

  it('picks the split from lifting days', () => {
    const s = (days: number) => compute({ ...sample, days }).split;
    expect([0, 1, 2, 3].map(s)).toEqual(['full', 'full', 'full', 'full']);
    expect(s(4)).toBe('ul');
    expect(s(5)).toBe('ulppl');
    expect(s(6)).toBe('ppl');
    expect(s(7)).toBe('ppl');
  });

  it('keeps the settling-in week: one more than the pure curve', () => {
    // 185 to 175 at 0.5063% a week is 10.95 weeks on the curve alone.
    const curve = Math.log(185 / 175) / -Math.log(1 - RATE * 0.675);
    expect(curve).toBeCloseTo(10.95, 1);
    expect(weeksFor(185, 175, RATE, 0.675)).toBe(Math.round(1 + curve));
  });
});

describe('Mifflin-St Jeor day-one maintenance', () => {
  const man = { inches: 70, age: 30, male: true };
  const woman = { inches: 65, age: 30, male: false };

  it('computes resting burn: 185 lb, 5\'10", 30-year-old man = 1,805 kcal', () => {
    expect(Math.round(mifflin(185, 70, 30, true))).toBe(1805);
    expect(Math.round(mifflin(140, 65, 30, false))).toBe(1356);
  });

  it('multiplies by the activity factor for lifting days', () => {
    expect(Math.round(maintenanceFor(185, 4, man))).toBe(Math.round(mifflin(185, 70, 30, true) * ACTIVITY[4]));
    expect(ACTIVITY[0]).toBeLessThan(ACTIVITY[3]);
    expect(ACTIVITY[3]).toBeLessThan(ACTIVITY[6]);
  });

  it('stays within 1% of the old multiplier on the worked example, so the date and 2,050 calories hold', () => {
    const old = compute(sample);
    const now = compute({ ...sample, body: man });
    expect(now.maint).toBe(2708);
    expect(Math.abs(now.maint / old.maint - 1)).toBeLessThan(0.01);
    expect(now.weeks).toBe(old.weeks);
    expect(now.kcal).toBe(2050);
    // The 25% cap binds here: 677, not the 694 the pace asks for.
    expect(now.deficit).toBe(677);
  });

  it('falls back to the weight multiplier without a complete body record', () => {
    expect(maintenanceFor(185, 4)).toBe(185 * 14.75);
    expect(maintenanceFor(185, 4, { inches: 0, age: 30, male: true })).toBe(185 * 14.75);
    expect(maintenanceFor(185, 4, { inches: 70, age: 5, male: true })).toBe(185 * 14.75);
  });

  it('gives a smaller man or woman a lower number than the weight multiplier would', () => {
    const w = 140;
    expect(maintenanceFor(w, 4, woman)).toBeLessThan(w * 14.75 + 1);
    expect(Math.round(maintenanceFor(w, 4, woman))).toBe(2034);
  });

  it('uses a 1,200 kcal floor for women and 1,500 otherwise', () => {
    const light = { goal: 'cut' as const, w0: 105, days: 0, lifts: 1, eat: 0, weekend: 0 };
    // 105 lb woman, 5'0", 60: Mifflin x 1.375 = 1,330; the 25% cap leaves about 1,000, so the floor decides.
    expect(compute({ ...light, body: { inches: 60, age: 60, male: false } }).kcal).toBe(1200);
    expect(compute(light).kcal).toBe(1500);
  });
});

describe('re-forecast from weigh-ins', () => {
  it('uses the plan with no data and the trend with full trust', () => {
    expect(reforecastWeeks(180, 170, 1, 2, 0)).toBeCloseTo(10, 5);
    expect(reforecastWeeks(180, 170, 1, 2, 1)).toBeCloseTo(5, 5);
    expect(reforecastWeeks(180, 170, 1, 2, 0.5)).toBeCloseTo(10 / 1.5, 5);
  });
  it('falls back to the plan when there is no observed rate yet', () => {
    expect(reforecastWeeks(180, 170, 1, null, 1)).toBeCloseTo(10, 5);
  });
  it('returns 0 at the goal and null when the trend is moving the wrong way or is far off', () => {
    expect(reforecastWeeks(170.1, 170, 1, 1, 1)).toBe(0);
    expect(reforecastWeeks(180, 170, 1, -0.5, 1)).toBeNull();
    expect(reforecastWeeks(180, 170, 1, 0.01, 1)).toBeNull();
  });
  it('shows a range skewed late: 1 week early, 3 weeks late', () => {
    expect([RANGE_EARLY, RANGE_LATE]).toEqual([1, 3]);
  });
});
