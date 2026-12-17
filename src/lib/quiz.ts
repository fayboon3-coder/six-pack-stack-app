import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Plan, TrainDay } from './types';
import SAMPLE from '../data/samplePlan.json';
import { buildEatOut, buildGrocery, buildMenu } from './menu';
import { buildFoodPlan, buildFoodGrocery } from './mealplan';
import { LEGACY_LIKES, QUICK_START, type Food } from '../data/foods';
import { withMyMeals, withMyOrders, withoutNoFoods, type MyMeal, type MyOrder } from './customize';
import { foodById } from '../data/foods';
import { buildTrain, defaultCfg, type TrainCfg } from './training';

/** Everything the quiz collects. Strings are the exact option labels (they go to Kit as-is). */
export type Quiz = {
  goal: string; sex: string; age: string; height_ft: string; height_in: string;
  weight: string; goal_weight: string; where_train: string; days: string; experience: string;
  tried: string[]; monthly_spend: string; eat_out: string; struggle: string;
  start_timing: string; ready_to_invest: string;
  /** Foods they'd eat every week and where they eat out (meal plan is built from these). */
  likes?: string[]; spots?: string[];
  /** Every food they picked (food ids) plus any they added themselves. */
  foods?: string[]; custom_foods?: Food[];
  /** Training split id and weekdays (0 = Sunday), from the split step. */
  split?: string; train_days?: number[]; train_cfg?: TrainCfg;
  /** Advanced customization: meals they eat, takeout they order, foods they won't eat. */
  my_meals?: MyMeal[]; my_orders?: MyOrder[]; no_foods?: string[];
  first_name: string; email: string; src?: string; done_at?: string;
  /** From the Stack Score: its Abs Day weeks for this goal weight, so both show the same date. */
  abs_weeks?: number; abs_goal?: string;
};

export const GOALS = ['Lose fat', 'Lose fat and see my abs', 'Build muscle and stay lean'];
export const SPEND_MID: Record<string, number> = { 'Under $50': 30, '$50–$100': 75, '$100–$200': 150, '$200+': 250 };

const KEY = 'sps:quiz';
export const savePendingQuiz = (q: Quiz) => AsyncStorage.setItem(KEY, JSON.stringify(q));
export const readPendingQuiz = async (): Promise<Quiz | null> => {
  try { const s = await AsyncStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return null; }
};
export const clearPendingQuiz = () => AsyncStorage.removeItem(KEY);

const num = (s: string) => Number(String(s).replace(/[^\d.]/g, '')) || 0;
const round = (n: number, to: number) => Math.round(n / to) * to;
const fmt = (n: number) => n.toLocaleString('en-US');

/** Most recent Sunday (today if Sunday), as YYYY-MM-DD: week 1 starts now. */
export function thisSunday(now = new Date()) {
  const d = new Date(now); d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The honest numbers behind the goal-date screen. */
export function projection(q: Pick<Quiz, 'weight' | 'goal_weight' | 'goal'> & { abs_weeks?: number; abs_goal?: string }) {
  const w = num(q.weight), g = num(q.goal_weight) || w;
  const build = q.goal === GOALS[2];
  const toLose = Math.max(0, w - g);
  // Same pace as the Stack Score's abs date, so the date they saw there matches the app:
  // about 1 lb a week with a lot to lose, 0.85 for the last 10 or so, 0.6 when building muscle at the same time.
  const rate = build ? 0 : q.goal === GOALS[0] ? 0.6 : toLose > 12 ? 1 : 0.85;
  const weeks = build || toLose === 0 ? 12 : Math.max(1, Math.ceil(toLose / rate));
  // Same goal weight as the Stack Score: use its Abs Day (which also counts their habits), so the date never changes between the two.
  const sameAsScore = !build && !!q.abs_weeks && !!q.abs_goal && Math.round(g) === Math.round(num(q.abs_goal));
  const wks = sameAsScore ? (q.abs_weeks as number) : weeks;
  const at12 = build ? w : Math.max(g, Math.round(w - rate * 12));
  const date = new Date(); date.setDate(date.getDate() + wks * 7);
  const end12 = new Date(); end12.setDate(end12.getDate() + 84);
  const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return { w, g, rate: +rate.toFixed(1), weeks: wks, at12, goalDate: label(date), end12: label(end12), build };
}

/** Calories, protein, fat and carbs from the quiz (Boon's playbook rules). */
export function targets(q: Quiz) {
  const w = num(q.weight), g = num(q.goal_weight) || w;
  const male = q.sex !== 'Female';
  const build = q.goal === GOALS[2];
  const mult = build ? (male ? 14 : 13) : (male ? 11 : 10);
  const kcal = Math.max(male ? 1500 : 1200, round(w * mult, 50));
  const protein = round((build ? w : g) * 0.8, 5);
  const fat = round(g * 0.35, 5);
  const carbs = Math.max(50, round((kcal - protein * 4 - fat * 9) / 4, 5));
  return { kcal, protein, fat, carbs };
}

/** The training week from the quiz (or from saved training choices). */
export function buildTraining(q: Quiz, cfg?: TrainCfg) {
  const c = cfg || q.train_cfg || defaultCfg(q);
  const t = buildTrain(c);
  return { d: t.d, e: t.e, cfg: t.cfg, c: t.c, sessions: t.d.length };
}

const meal = (o: { name: string; detail: string; kcal: string; protein: string }) => o;
const MEALS = SAMPLE.meals as Plan['meals'];

/** The foods to build from: the new picker's list, or the old 12 choices mapped to real foods. */
export function foodsOf(q: Pick<Quiz, 'foods' | 'likes' | 'custom_foods'>): string[] {
  if (q.foods?.length) return [...q.foods, ...(q.custom_foods || []).map((f) => f.id).filter((id) => !q.foods!.includes(id))];
  const old = (q.likes || []).flatMap((l) => LEGACY_LIKES[l] || []);
  return old.length ? [...new Set([...old, 'broccoli', 'salad_greens', 'salsa'])] : [];
}

/**
 * Meals, groceries and eating-out for these numbers: their picked foods (minus anything they
 * won't eat), with their own meals first in each slot and their own takeout orders first.
 * Used by the quiz, the food editor, advanced customization and every calorie re-set.
 */
export function mealPlanFor(q: Partial<Quiz>, kcal: number, protein: number) {
  const mine = q.my_meals || [];
  let foodIds = withoutNoFoods(foodsOf(q as Quiz), q.no_foods);
  if (!foodIds.length && mine.length) foodIds = withoutNoFoods(QUICK_START, q.no_foods);
  const custom = q.custom_foods || [];
  const fp = foodIds.length ? buildFoodPlan(kcal, protein, foodIds, custom) : null;
  const useFoods = !!fp && fp.meals.every((m) => m.options.length > 0);
  const pantry = foodIds.map((id) => custom.find((f) => f.id === id) || foodById(id)).filter(Boolean) as Food[];
  const picked = (q.likes || []).length > 0 || (q.foods || []).length > 0;
  const share = [0.22, 0.3, 0.13, 0.35];
  const proteinShare = [0.23, 0.32, 0.17, 0.28];
  const base = useFoods ? fp!.meals : picked ? buildMenu(kcal, protein, q.likes, q.spots) : (MEALS || []).map((m, k) => ({
    ...m,
    target: `about ${fmt(round(kcal * share[k], 50))} calories · ${round(protein * proteinShare[k], 5)} g protein`,
    options: m.options.map(meal),
  }));
  const meals = withMyMeals(base, mine, kcal, protein, pantry);
  const mealIds = [...new Set(mine.flatMap((m) => (m.items || []).map((x) => x.id)))];
  const grocery = useFoods ? buildFoodGrocery(meals, [...new Set([...foodIds, ...mealIds])], custom)
    : picked ? buildGrocery(q.likes) : SAMPLE.grocery.map((g) => ({ ...g, items: g.items.replace(' (no mushrooms)', '') }));
  const eat_out = withMyOrders(picked ? buildEatOut(q.spots) : SAMPLE.eat_out, q.my_orders, kcal, protein);
  return { meals, grocery, eat_out, picked: picked || useFoods, useFoods };
}

/** kcalOverride: the re-set's capped calories (weeks 4 and 8). */
export function buildFreePlan(q: Quiz, kcalOverride?: number): Plan {
  const t0 = targets(q);
  const t = kcalOverride ? { ...t0, kcal: kcalOverride, carbs: Math.max(50, round((kcalOverride - t0.protein * 4 - t0.fat * 9) / 4, 5)) } : t0;
  const mp = mealPlanFor(q, t.kcal, t.protein);
  const p = projection(q);
  const tr = buildTraining(q);
  const name = q.first_name.trim().split(' ')[0] || 'You';
  const sessions = tr.sessions;
  const goalShort = p.build
    ? `STRONGER AND LEANER BY ${p.end12.toUpperCase()}`
    : p.weeks <= 12 ? `${p.g} LBS BY ${p.goalDate.toUpperCase()}` : `${p.at12} LBS BY ${p.end12.toUpperCase()}`;
  const goalLong = p.build
    ? `<b>Add muscle</b> without adding fat: your lifts go up every week while your waist stays the same.`
    : p.weeks <= 12 ? `<b>Abs by ${p.goalDate}.</b> ${p.g} lbs (from ${p.w}), losing about ${p.rate} lbs a week.`
      : `<b>Abs by ${p.goalDate}.</b> ${p.at12} lbs in 12 weeks (from ${p.w}), then on to ${p.g}.`;

  return {
    name,
    goal_short: goalShort,
    goal_long: goalLong,
    abs_date: p.build ? '' : p.goalDate,
    kcal: fmt(t.kcal),
    protein: String(t.protein),
    fat: String(t.fat),
    carbs: String(t.carbs),
    steps: '8,000',
    days: tr.d.map((x) => x.t.split(' ')[0].slice(0, 3)).join(', '),
    stack: [
      { product: 'Creatine monohydrate (Nutricost, unflavored)', why: 'The most proven supplement there is. Plain monohydrate is all you need.', dose: '5 g (1 scoop)', when: 'Any time, every day', cost: 'about $12', buy: 'https://www.vitacost.com/products/nutricost-performance-creatine-monohydrate-unflavored-1-lb-454-g-145338' },
      { product: 'Whey protein (Optimum Nutrition Gold Standard)', why: `Only if food alone won't get you to ${t.protein} g of protein. One scoop closes the gap.`, dose: '1 scoop', when: 'When you are short on protein', cost: 'about $58', buy: 'https://www.vitacost.com/products/optimum-nutrition-gold-standard-100-whey-protein-french-vanilla-creme-5-lb-2-26-kg-27511' },
      { product: 'Black coffee', why: 'Caffeine is the part of most pre-workouts that actually works. Coffee does it for pennies.', dose: '1 cup', when: '30 min before training', cost: '$0 extra', buy_text: 'Your kitchen' },
    ],
    meals: mp.meals,
    ...(mp.picked ? { food: 'picked' } : {}),
    meal_note: `Pick one option per meal. Any 4 picks land close to ${fmt(t.kcal)} calories and ${t.protein} g of protein.`,
    rules: [
      'Protein first at every meal.',
      q.struggle === 'Weekends' ? 'Weekends: pick one, a big meal or the drinks, not both.' : 'Eat at roughly the same times every day. Skipped meals turn into 9pm snacking.',
      'Weigh in every morning. Only the weekly average matters.',
      `Hit ${t.protein} g of protein before you worry about anything else.`,
      'Never "start over Monday." The next meal is normal.',
    ],
    week1: [
      `Train ${tr.d.map((x) => x.t.split(' ')[0]).join(', ')}`,
      `Eat about ${fmt(t.kcal)} calories and ${t.protein} g of protein a day (pick from your meals, snap anything else to log it)`,
      'Walk 8,000 steps a day',
      ...(q.tried.some((x) => ['Fat burners', 'Test boosters', 'Greens powder'].includes(x)) ? ['Stop reordering fat burners, test boosters and greens powders. Finish or toss what you have.'] : []),
      'Weigh in every morning. Your trend and your abs date show up after a week',
      'Sunday: do your check-in in the app',
    ],
    eat_out: mp.eat_out,
    grocery: mp.grocery,
    phase1: `Hit all ${sessions} sessions and your protein every day. Steps up to 8,000. Learn the moves.`,
    phase2: 'Add weight or reps every week. Week 4: your calories get re-set to your new weight.',
    phase3: 'Keep the weights heavy while you get leaner. Week 12: final photos and results.',
    train: { n: name, s: thisSunday(), e: tr.e, d: tr.d, cfg: tr.cfg, c: tr.c },
  } as Plan;
}

/** The abs date for a plan: saved on the plan, else worked out from their quiz. Empty for a build-muscle goal. */
export function absDateOf(plan?: Partial<Plan> | null, quiz?: any): string {
  if (plan?.abs_date != null) return plan.abs_date;
  if (!quiz || !quiz.weight) return '';
  const p = projection(quiz);
  return p.build || p.w <= p.g ? '' : p.goalDate;
}
