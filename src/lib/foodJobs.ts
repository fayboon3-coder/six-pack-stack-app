import { addFood, updateFood, type FoodEntry, type MealSlot } from './food';
import { isoDate } from './logs';
import { describeMeal, scanLabel, scanMeal, type MealGuess } from './scan';
import { track } from './track';

/**
 * Background reads. A photo or a typed meal goes straight into the log as "Analyzing food…", the person
 * is sent back to their day, and the numbers fill in when Stack is done. No waiting on a loading screen.
 */
type Listener = () => void;
const listeners = new Set<Listener>();
const started: Record<string, number> = {};

export function onFoodChange(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn); }; }
const emit = () => listeners.forEach((fn) => { try { fn(); } catch {} });

/** When a pending entry started, so the progress bar can show how far along it is. */
export const startedAt = (id: string) => started[id] || 0;

const summary = (m: MealGuess) => {
  const t: any = m.total;
  return {
    kcal: t.kcal || 0, protein: t.protein || 0, carbs: t.carbs ?? null, fat: t.fat ?? null,
    fiber: t.fiber ?? null, sugar: t.sugar ?? null, sodium: t.sodium ?? null,
  };
};

const detail = (m: MealGuess) => m.items.map((x) => (x.portion ? `${x.name} (${x.portion})` : x.name)).join(', ');

async function run(entry: FoodEntry, d: string, work: () => Promise<{ ok: true; name: string; n: ReturnType<typeof summary>; note?: string | null; serving?: string | null } | { ok: false; msg: string }>) {
  started[entry.id] = Date.now();
  emit();
  let r: Awaited<ReturnType<typeof work>>;
  try { r = await work(); } catch { r = { ok: false, msg: "I couldn't read that one. Try again, or type it in." }; }
  if (r.ok) {
    await updateFood(entry.id, { pending: false, failed: null, name: r.name, ...r.n, qty: 1, per: { ...r.n }, serving: r.serving || '1 serving', note: r.note || null }, d);
    track('food_logged', { source: entry.source });
  } else {
    await updateFood(entry.id, { pending: false, failed: r.msg }, d);
  }
  delete started[entry.id];
  emit();
}

/** Snap a meal: log it now as "Analyzing food…", fill it in when the photo's read. */
export async function logPhoto(uri: string, meal: MealSlot, d = isoDate()) {
  const e = await addFood({ name: 'Analyzing food…', kcal: 0, protein: 0, source: 'photo', img: uri, meal, pending: true }, d);
  track('food_photo');
  run(e, d, async () => {
    const r = await scanMeal(uri);
    if (!r.ok) return { ok: false, msg: r.msg };
    return { ok: true, name: r.meal.total.name, n: summary(r.meal), note: [detail(r.meal), r.meal.note].filter(Boolean).join('. ') };
  });
  return e;
}

/** Snap a nutrition label. Supplements and odd labels still go through the label screen for the verdict. */
export async function logLabel(uri: string, meal: MealSlot, d = isoDate()) {
  const e = await addFood({ name: 'Reading label…', kcal: 0, protein: 0, source: 'label', img: uri, meal, pending: true }, d);
  track('label_photo');
  run(e, d, async () => {
    const r = await scanLabel(uri);
    if (!r.ok) return { ok: false, msg: r.msg };
    const l = r.label;
    const n = { kcal: l.kcal || 0, protein: l.protein || 0, carbs: l.carbs ?? null, fat: l.fat ?? null, fiber: null, sugar: null, sodium: null };
    return { ok: true, name: l.brand ? `${l.name} (${l.brand})` : l.name, n, serving: l.serving || '1 serving', note: l.note || null };
  });
  return e;
}

/** "Steak bowl and 5 dumplings": log it now, fill in the numbers when it's read. */
export async function logDescribed(text: string, meal: MealSlot, d = isoDate()) {
  const e = await addFood({ name: text.trim(), kcal: 0, protein: 0, source: 'describe', meal, pending: true }, d);
  run(e, d, async () => {
    const r = await describeMeal(text);
    if (!r.ok) return { ok: false, msg: r.msg };
    return { ok: true, name: r.meal.total.name, n: summary(r.meal), note: [detail(r.meal), r.meal.note].filter(Boolean).join('. ') };
  });
  return e;
}

/** Try a failed read again. */
export async function retry(entry: FoodEntry, d = isoDate()) {
  await updateFood(entry.id, { pending: true, failed: null }, d);
  const e = { ...entry, pending: true };
  if (entry.source === 'photo' && entry.img) run(e, d, async () => {
    const r = await scanMeal(entry.img!); if (!r.ok) return { ok: false, msg: r.msg };
    return { ok: true, name: r.meal.total.name, n: summary(r.meal), note: [detail(r.meal), r.meal.note].filter(Boolean).join('. ') };
  });
  else if (entry.source === 'label' && entry.img) run(e, d, async () => {
    const r = await scanLabel(entry.img!); if (!r.ok) return { ok: false, msg: r.msg };
    const l = r.label;
    return { ok: true, name: l.brand ? `${l.name} (${l.brand})` : l.name, n: { kcal: l.kcal || 0, protein: l.protein || 0, carbs: l.carbs ?? null, fat: l.fat ?? null, fiber: null, sugar: null, sodium: null }, serving: l.serving || '1 serving' };
  });
  else run(e, d, async () => {
    const r = await describeMeal(entry.name); if (!r.ok) return { ok: false, msg: r.msg };
    return { ok: true, name: r.meal.total.name, n: summary(r.meal), note: [detail(r.meal), r.meal.note].filter(Boolean).join('. ') };
  });
}

/** Anything still "Analyzing" from a run that was cut off (app closed mid-read) is marked as failed so it can be retried. */
export async function settleStale(list: FoodEntry[], d = isoDate()) {
  let changed = false;
  for (const f of list) if (f.pending && !started[f.id] && Date.now() - f.at > 90_000) { await updateFood(f.id, { pending: false, failed: 'This one got interrupted. Tap to try again.' }, d); changed = true; }
  return changed;
}

export const changed = emit;
