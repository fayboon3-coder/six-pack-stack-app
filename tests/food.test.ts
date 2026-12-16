import { describe, expect, it, vi } from 'vitest';
vi.mock('@react-native-async-storage/async-storage', () => { const m = new Map<string, string>(); return { default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); } } }; });
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock('../src/lib/preview', () => ({ isPreviewing: () => false }));
vi.mock('../src/lib/daily', async () => { let p = 0; return { num: (v: unknown) => Number(v) || 0, addProtein: async (g: number) => { p += g; return { protein: p }; }, __p: () => p }; });
import { addFood, readFood, sized, slotNow, totals, updateFood } from '../src/lib/food';
import * as daily from '../src/lib/daily';

describe('food log', () => {
  it('places meals by time of day', () => {
    const at = (h: number, m = 0) => { const d = new Date(2026, 0, 1, h, m); return slotNow(d); };
    expect(at(8)).toBe('breakfast'); expect(at(12)).toBe('lunch'); expect(at(16)).toBe('snack'); expect(at(19)).toBe('dinner'); expect(at(23)).toBe('snack');
  });
  it('scales servings', () => {
    expect(sized({ kcal: 120, protein: 24, carbs: 3, fat: 1.5 }, 1.5)).toMatchObject({ kcal: 180, protein: 36, carbs: 5, fat: 2 });
  });
  it('counts a photo read only once it is filled in, and keeps protein right on edits', async () => {
    const d = '2026-01-01';
    const e = await addFood({ name: 'Analyzing food…', kcal: 0, protein: 0, source: 'photo', pending: true, meal: 'lunch' }, d);
    expect(totals(await readFood(d)).kcal).toBe(0);
    expect((daily as any).__p()).toBe(0);
    await updateFood(e.id, { pending: false, name: 'Steak bowl', kcal: 800, protein: 50, per: { kcal: 800, protein: 50 }, qty: 1 }, d);
    expect(totals(await readFood(d))).toMatchObject({ kcal: 800, protein: 50 });
    expect((daily as any).__p()).toBe(50);
    await updateFood(e.id, { ...sized({ kcal: 800, protein: 50 }, 0.5), qty: 0.5 }, d);
    expect((daily as any).__p()).toBe(25);
  });
});
