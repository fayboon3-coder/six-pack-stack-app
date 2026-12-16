import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { isoDate } from './logs';
import { isPreviewing } from './preview';
import { addProtein, num } from './daily';
import { kcalEaten, readMeals } from './mealsToday';
import type { Plan } from './types';

/** Food log: anything eaten that isn't a ticked plan meal (photo, barcode, label, search, describe or quick add). */
export type FoodSource = 'photo' | 'barcode' | 'label' | 'quick' | 'search' | 'describe' | 'custom';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const SLOT_NAME: Record<MealSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

/** Numbers for one serving, so a logged food can be re-sized later. */
export type Per = { kcal: number; protein: number; carbs?: number | null; fat?: number | null; fiber?: number | null; sugar?: number | null; sodium?: number | null };

export type FoodEntry = {
  id: string; name: string; kcal: number; protein: number; carbs?: number | null; fat?: number | null;
  fiber?: number | null; sugar?: number | null; sodium?: number | null;
  source: FoodSource; at: number;
  /** The photo they snapped, or the product photo from the barcode. */
  img?: string | null;
  /** Which meal it belongs to. Older entries have none: they're placed by the time they were logged. */
  meal?: MealSlot;
  brand?: string | null;
  /** "1 cup", "2 eggs", "1 container (170 g)": one serving, and how many of them. */
  serving?: string | null; qty?: number; per?: Per | null;
  /** Still being read (photo or description): shows "Analyzing food…" until it's filled in. */
  pending?: boolean; failed?: string | null; note?: string | null;
};

const key = (d: string) => 'sps:food:' + d;
const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

/** The meal that fits right now: breakfast until 10:30, lunch until 2:30, snack until 5, dinner until 9, then snack. */
export function slotNow(t = new Date()): MealSlot {
  const m = t.getHours() * 60 + t.getMinutes();
  if (m >= 240 && m < 630) return 'breakfast';
  if (m >= 630 && m < 870) return 'lunch';
  if (m >= 870 && m < 1020) return 'snack';
  if (m >= 1020 && m < 1260) return 'dinner';
  return 'snack';
}
export const slotOf = (e: FoodEntry): MealSlot => e.meal || slotNow(new Date(e.at));

export async function readFood(d = isoDate()): Promise<FoodEntry[]> {
  try { const s = await AsyncStorage.getItem(key(d)); return s ? JSON.parse(s) : []; } catch { return []; }
}
async function writeFood(d: string, v: FoodEntry[]) { try { await AsyncStorage.setItem(key(d), JSON.stringify(v)); } catch {} }

const rid = () => Math.random().toString(36).slice(2, 10);
const rn = (v: unknown) => (v == null || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v)));

/** Log a food. Its protein counts toward today's protein (and Days Stacked). */
export async function addFood(e: Omit<FoodEntry, 'id' | 'at'> & { id?: string }, d = isoDate()) {
  const entry: FoodEntry = { ...e, kcal: Math.round(e.kcal || 0), protein: Math.round(e.protein || 0), id: e.id || rid(), at: Date.now(), meal: e.meal || slotNow() };
  const list = [...(await readFood(d)), entry];
  await writeFood(d, list);
  if (!entry.pending) {
    if (entry.protein) await addProtein(entry.protein, d);
    backup(entry, d);
  }
  return entry;
}

/** Change a logged food (servings, numbers, meal, or a finished photo read). Keeps today's protein right. */
export async function updateFood(id: string, patch: Partial<FoodEntry>, d = isoDate()) {
  const list = await readFood(d);
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const was = list[i];
  const next: FoodEntry = { ...was, ...patch };
  next.kcal = Math.round(next.kcal || 0); next.protein = Math.round(next.protein || 0);
  list[i] = next;
  await writeFood(d, list);
  const before = was.pending ? 0 : was.protein || 0, after = next.pending ? 0 : next.protein || 0;
  if (after !== before) await addProtein(after - before, d);
  if (!next.pending && !next.failed) { await unbackup(id); backup(next, d); }
  return next;
}

export async function removeFood(id: string, d = isoDate()) {
  const list = await readFood(d);
  const e = list.find((x) => x.id === id);
  if (!e) return list;
  const next = list.filter((x) => x.id !== id);
  await writeFood(d, next);
  if (e.protein && !e.pending) await addProtein(-e.protein, d);
  await unbackup(id);
  return next;
}

/** Scale a food to a number of servings, from its per-serving numbers. */
export function sized(per: Per, qty: number): Pick<FoodEntry, 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium'> {
  const m = (v?: number | null) => (v == null ? null : Math.round(v * qty));
  return { kcal: Math.round((per.kcal || 0) * qty), protein: Math.round((per.protein || 0) * qty), carbs: m(per.carbs), fat: m(per.fat), fiber: m(per.fiber), sugar: m(per.sugar), sodium: m(per.sodium) };
}

async function unbackup(id: string) {
  if (isPreviewing() || DEMO) return;
  try {
    const { data } = await supabase.auth.getSession(); const uid = data.session?.user.id;
    if (uid) await supabase.from('food_logs').delete().eq('user_id', uid).eq('client_id', id);
  } catch {}
}

async function backup(e: FoodEntry, d: string) {
  if (isPreviewing() || DEMO) return;
  try {
    const { data } = await supabase.auth.getSession(); const uid = data.session?.user.id; if (!uid) return;
    const src = (['photo', 'barcode', 'label', 'quick'] as FoodSource[]).includes(e.source) ? e.source : 'quick';
    await supabase.from('food_logs').insert({ user_id: uid, day: d, name: e.name.slice(0, 120), kcal: e.kcal, protein: e.protein, carbs: e.carbs ?? null, fat: e.fat ?? null, source: src, client_id: e.id });
  } catch {}
}

/** Totals for a day's log (pending reads don't count yet). */
export function totals(list: FoodEntry[]) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 };
  for (const f of list) {
    if (f.pending || f.failed) continue;
    t.kcal += f.kcal || 0; t.protein += f.protein || 0; t.carbs += f.carbs || 0; t.fat += f.fat || 0;
    t.fiber += f.fiber || 0; t.sugar += f.sugar || 0; t.sodium += f.sodium || 0;
  }
  return t;
}

/** Calories so far today: ticked plan meals + logged foods. */
export async function kcalToday(plan: Plan, d = isoDate()) {
  const [meals, food] = await Promise.all([readMeals(d), readFood(d)]);
  return kcalEaten(plan, meals) + totals(food).kcal;
}

export type Recent = Omit<FoodEntry, 'id' | 'at' | 'source' | 'meal' | 'pending' | 'failed'>;

/** What they've logged lately (newest first, one of each), so a repeat is one tap. */
export async function recentFoods(n = 8, days = 14): Promise<Recent[]> {
  const out: Recent[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < days && out.length < n; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const list = (await readFood(isoDate(d))).slice().reverse();
    for (const f of list) {
      const k = f.name.toLowerCase().trim();
      if (!k || seen.has(k) || f.pending || f.failed || (!f.kcal && !f.protein)) continue;
      seen.add(k);
      const qty = f.qty || 1;
      out.push({ name: f.name, brand: f.brand ?? null, kcal: f.kcal, protein: f.protein, carbs: f.carbs ?? null, fat: f.fat ?? null, img: f.img ?? null,
        serving: f.serving ?? null, qty, per: f.per ?? { kcal: f.kcal / qty, protein: f.protein / qty, carbs: f.carbs != null ? f.carbs / qty : null, fat: f.fat != null ? f.fat / qty : null } });
      if (out.length >= n) break;
    }
  }
  return out;
}

/** A few common quick adds, so logging a snack is two taps. */
export const QUICK = [
  { name: 'Protein shake', kcal: 160, protein: 30 },
  { name: 'Greek yogurt cup', kcal: 120, protein: 15 },
  { name: '3 eggs', kcal: 215, protein: 18 },
  { name: 'Protein bar', kcal: 200, protein: 20 },
  { name: 'Light beer', kcal: 110, protein: 1 },
  { name: 'Banana', kcal: 105, protein: 1 },
];

export const asNum = (v: unknown) => num(v);
export const roundOrNull = rn;
