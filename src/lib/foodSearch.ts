import { FOOD_DB, type Food } from '../data/foods';
import { searchFoods, portionLabel } from './parseFood';
import type { Per } from './food';

/**
 * One food you can log from search: its numbers for one serving, what a serving is, and where it came from.
 * Common foods come from the app's own list (instant, offline). Brands and packaged foods come from
 * Open Food Facts, a free public database.
 */
export type FoodHit = {
  key: string; name: string; brand?: string | null; serving: string;
  per: Per; img?: string | null; from: 'common' | 'packaged' | 'recent';
  /** For common foods: one unit (1 oz, 1 egg) and the usual amount, so servings read naturally. */
  food?: Food; qty?: number;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A common food at its usual portion ("6 oz chicken breast"). */
export function commonHit(f: Food, qty = f.def): FoodHit {
  return {
    key: 'c:' + f.id, name: f.name, serving: portionLabel(f, qty), from: 'common', food: f, qty,
    per: { kcal: f.kcal * qty, protein: r1(f.p * qty), carbs: r1(f.c * qty), fat: r1(f.f * qty) },
  };
}

export function searchCommon(q: string, n = 12): FoodHit[] {
  return searchFoods(q, n).map((f) => commonHit(f));
}

/** Everyday foods to show before they type anything. */
export function suggestions(n = 30): FoodHit[] {
  return FOOD_DB.filter((f) => !f.custom).slice(0, n).map((f) => commonHit(f));
}

const num = (v: unknown) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));

/** Packaged and branded foods from Open Food Facts. Per serving when the label has it, otherwise per 100 g. */
export async function searchPackaged(q: string, signal?: AbortSignal): Promise<FoodHit[]> {
  const s = q.trim();
  if (s.length < 3) return [];
  try {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(s)}&page_size=20&langs=en&fields=code,product_name,brands,serving_size,nutriments,image_front_small_url`;
    const r = await fetch(url, { signal });
    if (!r.ok) return [];
    const j = await r.json();
    const out: FoodHit[] = [];
    for (const p of j?.hits || []) {
      const n = p.nutriments || {};
      const hasServing = n['energy-kcal_serving'] != null;
      const pick = (k: string) => num(hasServing ? n[`${k}_serving`] : n[`${k}_100g`]);
      const kcal = pick('energy-kcal');
      const name = String(p.product_name || '').trim();
      if (!name || kcal == null) continue;
      const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands ? String(p.brands).split(',')[0].trim() : null;
      const sodium = pick('sodium');
      out.push({
        key: 'p:' + (p.code || name), name, brand, from: 'packaged', img: p.image_front_small_url || null,
        serving: hasServing && p.serving_size ? String(p.serving_size) : '100 g',
        per: { kcal: Math.round(kcal), protein: r1(pick('proteins') || 0), carbs: pick('carbohydrates'), fat: pick('fat'), fiber: pick('fiber'), sugar: pick('sugars'), sodium: sodium != null ? Math.round(sodium * 1000) : null },
      });
    }
    // One of each product name + brand.
    const seen = new Set<string>();
    return out.filter((h) => { const k = (h.name + '|' + (h.brand || '')).toLowerCase(); return seen.has(k) ? false : (seen.add(k), true); });
  } catch { return []; }
}
