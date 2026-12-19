import { describe, expect, it } from 'vitest';
import { RELIABLE_MAX_REPS, brzycki, epley, estimatedMax, repsToFailure } from '../src/lib/strength';

// Hevy's published percentage of 1RM by reps, 1 to 30 (help.hevyapp.com, "1RM Explained").
const HEVY = [100, 97, 94, 92, 89, 86, 83, 81, 78, 75, 73, 71, 70, 68, 67, 65, 64, 63, 61, 60, 59, 58, 57, 56, 55, 54, 53, 52, 51, 50];

describe('estimated max', () => {
  it('stays within 0.9% of Hevy\'s table at every rep count from 1 to 30', () => {
    HEVY.forEach((pct, i) => {
      const reps = i + 1;
      const hevy = 100 / (pct / 100);
      const ours = estimatedMax(100, reps)!.max;
      expect(Math.abs(hevy / ours - 1)).toBeLessThan(0.009);
    });
  });
  it('is the lower of Epley and Brzycki', () => {
    for (let r = 1; r <= 30; r++) expect(estimatedMax(200, r)!.max).toBe(Math.min(epley(200, r), brzycki(200, r)));
  });
  it('removes the 3% to 4% Epley overstatement at low reps', () => {
    for (const r of [3, 4, 5]) expect(epley(100, r) / estimatedMax(100, r)!.max - 1).toBeGreaterThan(0.025);
    expect(estimatedMax(100, 5)!.max).toBeCloseTo(112.5, 1);
  });
  it('keeps Brzycki from running away at high reps', () => {
    expect(brzycki(100, 20)).toBeGreaterThan(200);
    expect(estimatedMax(100, 20)!.max).toBeCloseTo(166.7, 1);
  });
  it('marks sets above 12 reps as not reliable', () => {
    expect(estimatedMax(100, RELIABLE_MAX_REPS)!.reliable).toBe(true);
    expect(estimatedMax(100, RELIABLE_MAX_REPS + 1)!.reliable).toBe(false);
  });
  it('returns the weight for a single and null for nothing to estimate', () => {
    expect(estimatedMax(225, 1)!.max).toBe(225);
    expect(estimatedMax(0, 5)).toBeNull();
    expect(estimatedMax(100, 0)).toBeNull();
    expect(estimatedMax(100, 31)).toBeNull();
  });
  it('adds the reps left in reserve to get reps to failure', () => {
    expect(repsToFailure(8, 2)).toBe(10);
    expect(estimatedMax(100, repsToFailure(8, 2))!.max).toBeCloseTo(133.3, 1);
  });
});
