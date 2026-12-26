import { XenKitchenCategory, XenKitchenItem, XenKitchenMealPlan, XenKitchenPlan } from "../models/xenKitchen";
import { signedUrlsFor, thumbnailUrlsFor } from "./appFiles";
import { PLAN_SLOTS, buildShoppingList, extraLine, type ShoppingLine } from "../../shared/xenkitchen/shopping";

// Reading meal plans: the meals in a range, the shopping list they add up to, and the overview of every plan a person
// is on. Shared by the plan routes and the home page's cards.

type PlanDoc = InstanceType<typeof XenKitchenMealPlan>;

const DAY_MS = 86_400_000;
/** The calendar day `days` after `d` ("2026-03-04"). */
export const shiftDay = (d: string, days: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const slotOrder = (slot: string | null | undefined) => {
  const at = PLAN_SLOTS.indexOf((slot || "") as (typeof PLAN_SLOTS)[number]);
  // Meals with a time come in the order of the day; those without come after them.
  return at <= 0 ? PLAN_SLOTS.length : at;
};

/** The meals of a plan between two days (inclusive). */
export const planFor = (planId: string, from: string, to: string) =>
  mealsWhere({ plan_id: planId, date: { $gte: from, $lte: to } });

/**
 * Planned meals, in the order they are eaten, each with its recipe (null for a meal that is only text) and the recipe's
 * category. An entry whose recipe is gone is dropped and removed.
 */
async function mealsWhere(filter: Record<string, unknown>) {
  const entries = await XenKitchenPlan.find(filter).sort({ date: 1, created_at: 1 }).lean();
  const items = await XenKitchenItem.find(
    { _id: { $in: entries.filter((e) => e.item_id).map((e) => e.item_id) } },
    "title servings ingredients category_id images",
  ).lean();
  const categories = await XenKitchenCategory.find(
    { _id: { $in: items.flatMap((i) => (i.category_id ? [i.category_id] : [])) } },
    "color icon",
  ).lean();
  const looks = new Map(categories.map((c) => [String(c._id), c]));
  const byId = new Map(items.map((i) => [String(i._id), i]));
  const dangling = entries.filter((e) => e.item_id && !byId.has(String(e.item_id)));
  if (dangling.length > 0) await XenKitchenPlan.deleteMany({ _id: { $in: dangling.map((e) => e._id) } });
  type Item = (typeof items)[number];
  type Category = (typeof categories)[number];
  const planned: Array<{ entry: (typeof entries)[number]; item: Item | null; category: Category | null }> = [];
  for (const e of entries) {
    const item = e.item_id ? byId.get(String(e.item_id)) : null;
    if (item || !e.item_id) {
      planned.push({ entry: e, item: item ?? null, category: looks.get(String(item?.category_id)) ?? null });
    }
  }
  return planned.sort(
    (a, b) => a.entry.date.localeCompare(b.entry.date) || slotOrder(a.entry.slot) - slotOrder(b.entry.slot),
  );
}

type Planned = Awaited<ReturnType<typeof planFor>>[number];
type PlannedItem = { _id: unknown; title?: string | null; servings?: number | null };

export const serialize = ({
  entry,
  item,
  category = null,
  photo = null,
}: {
  entry: Planned["entry"];
  item: PlannedItem | null;
  category?: { color?: string | null; icon?: string | null } | null;
  photo?: string | null;
}) => ({
  _id: String(entry._id),
  date: entry.date,
  item_id: item ? String(item._id) : null,
  title: item ? item.title || "Untitled" : entry.text || "Meal",
  slot: entry.slot || "",
  servings: entry.servings ?? null,
  recipe_servings: item?.servings ?? null,
  color: category?.color ?? null,
  icon: category?.icon ?? null,
  photo,
  bought: !!entry.bought_at,
});

/** Meals as the client sees them, each with a link to a small version of its recipe's first photo. */
export async function serializeMeals(planned: Planned[]) {
  const first = (p: Planned) => p.item?.images?.[0];
  const ids = [...new Set(planned.flatMap((p) => (first(p)?.file_id ? [String(first(p)!.file_id)] : [])))];
  const thumbs = await thumbnailUrlsFor(ids);
  const full = await signedUrlsFor(
    ids.filter((id) => !thumbs.has(id)),
    60,
  );
  return planned.map((p) => {
    const id = String(first(p)?.file_id);
    return serialize({ ...p, photo: thumbs.get(id) ?? full.get(id) ?? first(p)?.url ?? null });
  });
}

/** Whether a shopping list is open. */
export const listOpen = (plan: PlanDoc) => !!plan.shopping?.started_at;

/** The meals the open list is for that are still planned and not bought, and the ingredients they add up to. */
export async function shoppingFor(plan: PlanDoc) {
  const ids = plan.shopping?.meal_ids ?? [];
  const meals = ids.length
    ? (await mealsWhere({ _id: { $in: ids }, plan_id: plan._id })).filter((p) => p.item && !p.entry.bought_at)
    : [];
  const lines = buildShoppingList(
    meals.map(({ entry, item }) => ({
      title: item!.title || "Untitled",
      servings: entry.servings ?? null,
      recipeServings: item!.servings ?? null,
      ingredients: item!.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
    })),
  );
  return { meals, lines };
}

export const extrasOf = (plan: PlanDoc) =>
  (plan.shopping?.extras ?? []).map((e) => ({ _id: String(e._id), text: e.text ?? "", done: !!e.done }));

/** What is still to buy: the lines nobody ticked, then the hand-added things nobody ticked. */
export const toBuy = (lines: ShoppingLine[], plan: PlanDoc) => [
  ...lines.filter((l) => !(plan.shopping?.have ?? []).includes(l.key)),
  ...extrasOf(plan)
    .filter((e) => !e.done)
    .map(extraLine),
];

interface OverviewMeal {
  title: string;
  slot: string;
  item_id: string | null;
  color: string | null;
  icon: string | null;
  photo: string | null;
}

/** One plan as the XenKitchen page and the home page show it: today's meals, what is next, and its shopping list if one is under way. */
export interface PlanOverview {
  _id: string;
  name: string;
  people: number;
  today: OverviewMeal[];
  /** The first day after today with something planned, within a week. */
  next: { date: string; meals: OverviewMeal[] } | null;
  /** Null unless a list is open: how many of its things are got. */
  shopping: { got: number; total: number } | null;
}

/** Every plan the person is on, for `today` (their calendar day). Reads only: it never makes a plan or a list. */
export async function plansOverview(uid: string, today: string): Promise<PlanOverview[]> {
  const plans = await XenKitchenMealPlan.find({ "members.user_id": uid }).sort({ created_at: 1 });
  return Promise.all(
    plans.map(async (plan) => {
      const meals = await serializeMeals(await planFor(plan.id, today, shiftDay(today, 6)));
      const on = (date: string) =>
        meals
          .filter((m) => m.date === date)
          .map(({ title, slot, item_id, color, icon, photo }) => ({ title, slot, item_id, color, icon, photo }));
      const nextDay = meals.find((m) => m.date > today)?.date;
      let shopping: PlanOverview["shopping"] = null;
      if (listOpen(plan)) {
        const { lines } = await shoppingFor(plan);
        const total = lines.length + extrasOf(plan).length;
        shopping = { got: total - toBuy(lines, plan).length, total };
      }
      return {
        _id: plan.id as string,
        name: plan.name,
        people: plan.members.length,
        today: on(today),
        next: nextDay ? { date: nextDay, meals: on(nextDay) } : null,
        shopping,
      };
    }),
  );
}
