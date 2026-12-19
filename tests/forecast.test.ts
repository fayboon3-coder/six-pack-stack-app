import { describe, expect, it } from 'vitest';
import { compute, dateAt, weeksFor, RATE } from '../src/lib/forecast';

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
