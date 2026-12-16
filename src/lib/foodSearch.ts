import { FOOD_DB, type Food } from '../data/foods';
import { searchFoods, portionLabel } from './parseFood';
import type { Per } from './food';
import { readProduct } from './scan';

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


/** Packaged and branded foods from Open Food Facts. Per serving when the label has it, otherwise per 100 g. */
export async function searchPackaged(q: string, signal?: AbortSignal): Promise<FoodHit[]> {
  const s = q.trim();
  if (s.length < 3) return [];
  try {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(s)}&page_size=20&langs=en&fields=code,product_name,product_name_en,brands,serving_size,serving_quantity,nutriments,image_front_small_url`;
    const r = await fetch(url, { signal });
    if (!r.ok) return [];
    const j = await r.json();
    const out: FoodHit[] = [];
    for (const raw of j?.hits || []) {
      const p = { ...raw, brands: Array.isArray(raw.brands) ? raw.brands.join(',') : raw.brands };
      const n = readProduct(p);
      if (!n || !String(raw.product_name || '').trim()) continue;
      out.push({
        key: 'p:' + (raw.code || n.name), name: n.name, brand: n.brand || null, from: 'packaged', img: raw.image_front_small_url || null, serving: n.serving || '100 g',
        per: { kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat, fiber: n.fiber, sugar: n.sugar, sodium: n.sodium },
      });
    }
    // One of each product name + brand.
    const seen = new Set<string>();
    return out.filter((h) => { const k = (h.name + '|' + (h.brand || '')).toLowerCase(); return seen.has(k) ? false : (seen.add(k), true); });
  } catch { return []; }
}
