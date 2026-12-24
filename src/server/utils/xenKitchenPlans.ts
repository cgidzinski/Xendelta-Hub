import { XenKitchenItem, XenKitchenMealPlan, XenKitchenPlan } from "../models/xenKitchen";
import { PLAN_SLOTS, buildShoppingList, extraLine, type ShoppingLine } from "../../shared/xenkitchen/shopping";

// Reading meal plans: the meals in a range, the shopping list they add up to, and the overview of every plan a person
// is on. Shared by the plan routes and the home page's cards.

type PlanDoc = InstanceType<typeof XenKitchenMealPlan>;

const slotOrder = (slot: string | null | undefined) => {
  const at = PLAN_SLOTS.indexOf((slot || "") as (typeof PLAN_SLOTS)[number]);
  // Meals with a time come in the order of the day; those without come after them.
  return at <= 0 ? PLAN_SLOTS.length : at;
};

/**
 * Entries in a range, in the order of the day, each with its recipe (null for a meal that is only text). An entry whose
 * recipe is gone is dropped and removed.
 */
export async function planFor(planId: string, from: string, to: string) {
  const entries = await XenKitchenPlan.find({ plan_id: planId, date: { $gte: from, $lte: to } })
    .sort({ date: 1, created_at: 1 })
    .lean();
  const items = await XenKitchenItem.find(
    { _id: { $in: entries.filter((e) => e.item_id).map((e) => e.item_id) } },
    "title servings ingredients",
  ).lean();
  const byId = new Map(items.map((i) => [String(i._id), i]));
  const dangling = entries.filter((e) => e.item_id && !byId.has(String(e.item_id)));
  if (dangling.length > 0) await XenKitchenPlan.deleteMany({ _id: { $in: dangling.map((e) => e._id) } });
  type Item = (typeof items)[number];
  const planned: Array<{ entry: (typeof entries)[number]; item: Item | null }> = [];
  for (const e of entries) {
    const item = e.item_id ? byId.get(String(e.item_id)) : null;
    if (item || !e.item_id) planned.push({ entry: e, item: item ?? null });
  }
  return planned.sort(
    (a, b) => a.entry.date.localeCompare(b.entry.date) || slotOrder(a.entry.slot) - slotOrder(b.entry.slot),
  );
}

type Planned = Awaited<ReturnType<typeof planFor>>[number];
type PlannedItem = { _id: unknown; title?: string | null; servings?: number | null };

export const serialize = ({ entry, item }: { entry: Planned["entry"]; item: PlannedItem | null }) => ({
  _id: String(entry._id),
  date: entry.date,
  item_id: item ? String(item._id) : null,
  title: item ? item.title || "Untitled" : entry.text || "Meal",
  slot: entry.slot || "",
  servings: entry.servings ?? null,
  recipe_servings: item?.servings ?? null,
});

/** The shopping list for the recipes planned in a range. Meals that are only text add nothing. */
export async function shoppingFor(planId: string, from: string, to: string) {
  const plan = (await planFor(planId, from, to)).filter((p) => p.item);
  const lines = buildShoppingList(
    plan.map(({ entry, item }) => ({
      title: item!.title || "Untitled",
      servings: entry.servings ?? null,
      recipeServings: item!.servings ?? null,
      ingredients: item!.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
    })),
  );
  return { meals: plan.length, lines };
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

/** One plan as the XenKitchen page and the home page show it: today's meals, and its shopping list if one is under way. */
export interface PlanOverview {
  _id: string;
  name: string;
  people: number;
  today: Array<{ title: string; slot: string; item_id: string | null }>;
  /** Null until a list is started, and again once everything on it is got or it is discarded. */
  shopping: { from: string; to: string; to_buy: number; total: number } | null;
}

/** Every plan the person is on, for `today` (their calendar day). Reads only: it never makes a plan or a list. */
export async function plansOverview(uid: string, today: string): Promise<PlanOverview[]> {
  const plans = await XenKitchenMealPlan.find({ "members.user_id": uid }).sort({ created_at: 1 });
  return Promise.all(
    plans.map(async (plan) => {
      const meals = (await planFor(plan.id, today, today)).map(serialize);
      let shopping: PlanOverview["shopping"] = null;
      if (plan.shopping?.from && plan.shopping.to) {
        const { from, to } = plan.shopping;
        const { lines } = await shoppingFor(plan.id, from, to);
        const total = lines.length + extrasOf(plan).length;
        const left = toBuy(lines, plan).length;
        if (left > 0) shopping = { from, to, to_buy: left, total };
      }
      return {
        _id: plan.id as string,
        name: plan.name,
        people: plan.members.length,
        today: meals.map((m) => ({ title: m.title, slot: m.slot, item_id: m.item_id })),
        shopping,
      };
    }),
  );
}
