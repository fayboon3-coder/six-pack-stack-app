import { describe, expect, it } from 'vitest';
import { bestOf, maintenance, plates, platesLabel, prFor, restFor, smartTarget, strengthChange, warmups } from '../src/lib/lifts';

describe('lifting math', () => {
  it('rest follows the rep range', () => {
    expect(restFor('3 × 4–6')).toBe(180);
    expect(restFor('3 × 8–10')).toBe(120);
    expect(restFor('3 × 12–15')).toBe(90);
  });
  it('warm-ups ramp up below the working weight', () => {
    expect(warmups(225, true)).toEqual([{ weight: 45, reps: 10 }, { weight: 115, reps: 8 }, { weight: 160, reps: 5 }, { weight: 190, reps: 2 }]);
    expect(warmups(50, false)).toEqual([]);
  });
  it('plates per side', () => {
    expect(plates(225).each).toEqual([45, 45]);
    expect(plates(185).each).toEqual([45, 25]);
    expect(platesLabel(135)).toBe('45 a side');
    expect(platesLabel(230)).toBe('2×45 + 2.5 a side');
    expect(platesLabel(45)).toBe('Empty bar');
  });
  it('personal records against all history', () => {
    const b = bestOf([{ weight: 135, reps: 8 }, { weight: 145, reps: 5 }]);
    expect(prFor(b, 150, 3)?.kind).toBe('weight');
    expect(prFor(b, 135, 9)?.kind).toBe('reps');
    expect(prFor(b, 135, 8)).toBeNull();
    expect(prFor(bestOf([]), 135, 8)).toBeNull();
  });
  it('feedback moves the target', () => {
    const base = { weight: 135, reps: 9, tag: 'reps' as const, note: '' };
    expect(smartTarget(base, { target: '3 × 8–10', fb: { date: 'x', feel: 'easy' }, week: 6 })?.weight).toBe(140);
    expect(smartTarget(base, { target: '3 × 8–10', fb: { date: 'x', feel: 'fail' }, week: 6 })?.weight).toBe(120);
    expect(smartTarget(base, { target: '3 × 8–10', fb: { date: 'x', feel: 'right', joints: true }, week: 6 })?.swap).toBe(true);
    // re-set week ignores feedback
    expect(smartTarget(base, { target: '3 × 8–10', fb: { date: 'x', feel: 'easy' }, week: 4 })?.weight).toBe(135);
  });
  it('stalls trigger a lighter day', () => {
    const base = { weight: 135, reps: 9, tag: 'reps' as const, note: '' };
    const s = (w: number, r: number) => ({ date: 'd', sets: [{ weight: w, reps: r }] });
    const out = smartTarget(base, { target: '3 × 8–10', hist: [s(135, 9), s(135, 8), s(135, 9)], week: 6 });
    expect(out?.weight).toBe(120);
  });
  it('strength score is the median change', () => {
    expect(strengthChange({ a: [100, 110], b: [200, 240], c: [50, 50] })?.pct).toBe(10);
    expect(strengthChange({ a: [100] })).toBeNull();
  });
  it('maintenance from intake and trend', () => {
    const days = Array.from({ length: 12 }, (_, i) => ({ date: String(i), kcal: 2200 }));
    expect(maintenance(days, -1)?.kcal).toBe(2700);
    expect(maintenance(days.slice(0, 5), -1)).toBeNull();
  });
});
