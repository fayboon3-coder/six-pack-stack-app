/**
 * Estimated one-rep max, the way Hevy's published table behaves: the LOWER of Epley and Brzycki.
 * Hevy's own table follows Brzycki below 10 reps and Epley above, which is that lower value to
 * within 0.9% at every rep count from 1 to 30 (checked in tests/strength.test.ts against Hevy's
 * published percentages). Epley alone overstates the max by 3% to 4% at 3 to 5 reps.
 *
 * Sets above 12 reps are estimated but marked not reliable: accuracy falls past about 10 reps, so
 * they should not set a load. See the doc "Linea accuracy engine".
 */
export const RELIABLE_MAX_REPS = 12;

export const epley = (w: number, reps: number) => (reps <= 1 ? w : w * (1 + reps / 30));
export const brzycki = (w: number, reps: number) => (reps <= 1 ? w : (w * 36) / (37 - reps));

export type MaxEstimate = { max: number; reliable: boolean };

/** Null when there is nothing to estimate (no weight, no reps, or more than 30 reps). */
export function estimatedMax(weight: number, reps: number): MaxEstimate | null {
  if (!(weight > 0) || !(reps >= 1) || reps > 30) return null;
  const r = Math.round(reps);
  return { max: Math.min(epley(weight, r), brzycki(weight, r)), reliable: r <= RELIABLE_MAX_REPS };
}

/** Reps to failure from a set done with `reserve` reps left (0, 1 or 2; 3 or more is too unreliable to use). */
export function repsToFailure(reps: number, reserve: 0 | 1 | 2): number {
  return reps + reserve;
}
