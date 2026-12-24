import { formatAmount, normalizeIngredientName, parseAmount } from "./kitchen";

// A shopping list from planned meals: every ingredient of every planned recipe, scaled to the servings planned, with the
// same ingredient in the same unit added together. Pure, so the server (which builds it) and the tests share one set of rules.

export interface PlannedMeal {
  title: string;
  /** Servings planned for this meal; null or 0 means "as the recipe is written". */
  servings: number | null;
  /** Servings the recipe is written for, when it says. */
  recipeServings: number | null;
  ingredients: Array<{ name: string; quantity: string; unit: string }>;
}

/** When in the day a planned meal is; "" is no particular time. */
export const PLAN_SLOTS = ["", "breakfast", "lunch", "dinner"] as const;
export type PlanSlot = (typeof PLAN_SLOTS)[number];
export const PLAN_SLOT_LABELS: Record<PlanSlot, string> = {
  "": "Any time",
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};
/** The longest a meal with no recipe ("Leftovers") can be. */
/** "Tonight: Tomato pasta" for a day's meals, or null when there are none. Named for the time of day when they agree. */
export function mealsLabel(meals: Array<{ title: string; slot?: string | null }>): string | null {
  if (meals.length === 0) return null;
  const slots = new Set(meals.map((m) => m.slot || ""));
  const only = slots.size === 1 ? [...slots][0] : "";
  const when =
    only === "dinner" ? "Tonight" : only === "breakfast" ? "Breakfast" : only === "lunch" ? "Lunch" : "Today";
  const names = meals.slice(0, 2).map((m) => m.title);
  return `${when}: ${names.join(", ")}${meals.length > 2 ? ` +${meals.length - 2}` : ""}`;
}

export const PLAN_TEXT_MAX = 80;
/** A meal plan: how long its name can be, and how many people can use one. */
export const MEAL_PLAN_NAME_MAX = 60;
export const MEAL_PLAN_PEOPLE_MAX = 20;
/** The most days the plan shows, or a shopping list covers, at once. */
export const PLAN_VIEW_MAX_DAYS = 60;
/** Things added to a shopping list by hand: how long, and how many. */
export const SHOPPING_EXTRA_MAX = 120;
export const SHOPPING_EXTRAS_LIMIT = 50;
/** A hand-added item as a line, so it can go to a note beside the ingredients. */
export const extraLine = (extra: { _id: string; text: string }): ShoppingLine => ({
  key: `+${extra._id}`,
  name: extra.text,
  quantity: "",
  unit: "",
  sources: [],
});

export interface ShoppingLine {
  /** What makes this line this line: its ingredient and unit. Stays the same when the amount changes. */
  key: string;
  name: string;
  /** The total, as a cook would write it ("2½"), or "" when no amount was given (salt, "a pinch"). */
  quantity: string;
  unit: string;
  /** The recipes it is for, once each, in the order they were planned. */
  sources: string[];
}

// Spellings of a unit that mean the same, so "2 cups" and "1 cup" add up. Anything else is kept as written (lower-cased).
const UNIT_ALIASES: Record<string, string> = {
  teaspoon: "tsp",
  teaspoons: "tsp",
  tsps: "tsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  tbs: "tbsp",
  tbsps: "tbsp",
  cups: "cup",
  ounce: "oz",
  ounces: "oz",
  pound: "lb",
  pounds: "lb",
  lbs: "lb",
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  milliliter: "ml",
  milliliters: "ml",
  millilitre: "ml",
  millilitres: "ml",
  liter: "l",
  liters: "l",
  litre: "l",
  litres: "l",
  clove: "clove",
  cloves: "clove",
  can: "can",
  cans: "can",
  slice: "slice",
  slices: "slice",
  stick: "stick",
  sticks: "stick",
  bunch: "bunch",
  bunches: "bunch",
  package: "package",
  packages: "package",
  pkg: "package",
};
const unitKey = (unit: string) => {
  const u = unit.trim().toLowerCase().replace(/\.$/, "");
  return UNIT_ALIASES[u] ?? u;
};
// Units that are words get an "s" for more than one ("cups"); abbreviations (tsp, g, oz) never do.
const PLURALS: Record<string, string> = {
  cup: "cups",
  clove: "cloves",
  can: "cans",
  slice: "slices",
  stick: "sticks",
  bunch: "bunches",
  package: "packages",
};
/** How to print a unit for a total: a spelling we know is printed the one way, anything else as it was first written. */
const unitLabel = (written: string, total: number) => {
  const key = unitKey(written);
  const known = key in PLURALS || Object.values(UNIT_ALIASES).includes(key);
  if (!known) return written;
  return total > 1 && PLURALS[key] ? PLURALS[key] : key;
};

/** The number in a quantity: "2", "1 1/2", "½", or a range ("2-3", where the larger end is taken so there's enough). */
function amountOf(quantity: string): number | null {
  const q = quantity.trim();
  if (!q) return null;
  const range = /^(.+?)\s*[-–]\s*(.+)$/.exec(q);
  if (range) {
    const [a, b] = [parseAmount(range[1]), parseAmount(range[2])];
    if (a !== null && b !== null) return Math.max(a, b);
  }
  return parseAmount(q);
}

/**
 * One word for one thing, so "1 lemon" and "2 lemons" add up: the last word of the name without its plural ending.
 * Only used to compare names, never shown.
 */
function singular(name: string): string {
  return normalizeIngredientName(name).replace(/(\S+)$/, (word) => {
    if (word.length < 4) return word;
    if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
    if (word.endsWith("oes")) return word.slice(0, -2);
    if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us")) return word.slice(0, -1);
    return word;
  });
}

/** Merge the ingredients of planned meals into one list, sorted by name. */
export function buildShoppingList(meals: PlannedMeal[]): ShoppingLine[] {
  const merged = new Map<string, { name: string; unit: string; total: number; sources: string[] }>();
  for (const meal of meals) {
    const factor =
      meal.servings && meal.servings > 0 && meal.recipeServings && meal.recipeServings > 0
        ? meal.servings / meal.recipeServings
        : 1;
    for (const ing of meal.ingredients) {
      const name = ing.name.trim();
      if (!name) continue;
      const key = `${singular(name)}|${unitKey(ing.unit)}`;
      const line = merged.get(key) ?? { name, unit: ing.unit.trim(), total: 0, sources: [] };
      // Written both ways ("Lemon", "lemons"): a list of several reads better with the plural, which is the longer one.
      if (name.length > line.name.length) line.name = name;
      const amount = amountOf(ing.quantity);
      // An amount that can't be read ("a pinch") adds nothing to the total, but the ingredient is still on the list.
      if (amount !== null) line.total += amount * factor;
      if (!line.sources.includes(meal.title)) line.sources.push(meal.title);
      merged.set(key, line);
    }
  }
  return [...merged.entries()]
    .map(([key, l]) => ({
      key,
      name: l.name,
      quantity: l.total > 0 ? formatAmount(l.total) : "",
      unit: l.total > 0 ? unitLabel(l.unit, l.total) : "",
      sources: l.sources,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** One line of the list as text: "2½ cups flour", "salt". */
export const shoppingLineText = (line: Pick<ShoppingLine, "name" | "quantity" | "unit">) =>
  [line.quantity, line.quantity ? line.unit : "", line.name].filter(Boolean).join(" ");

/** A line of the shopping list that was put in a note: which checklist item it became, and its text then. */
export interface SentLine {
  key: string;
  item_id: string;
  text: string;
}

/**
 * What sending the list again would change in the note it went to. A new line is added and a line whose amount changed
 * is rewritten. A line no longer needed is taken out, but only while nobody has ticked or reworded it. An item someone
 * removed from the note by hand stays removed, and items typed in by hand are never touched.
 */
export function shoppingChanges(
  lines: ShoppingLine[],
  sent: SentLine[],
  noteItems: Array<{ _id: string; text: string; done: boolean }>,
) {
  const items = new Map(noteItems.map((i) => [i._id, i]));
  const before = new Map(sent.map((s) => [s.key, s]));
  const wanted = new Set(lines.map((l) => l.key));
  const add: ShoppingLine[] = [];
  const rewrite: Array<{ item_id: string; line: ShoppingLine }> = [];
  for (const line of lines) {
    const was = before.get(line.key);
    if (!was) add.push(line);
    else {
      const item = items.get(was.item_id);
      if (item && item.text === was.text && item.text !== shoppingLineText(line)) {
        rewrite.push({ item_id: was.item_id, line });
      }
    }
  }
  const remove = sent.filter((s) => {
    const item = items.get(s.item_id);
    return !wanted.has(s.key) && !!item && !item.done && item.text === s.text;
  });
  return { add, rewrite, remove, count: add.length + rewrite.length + remove.length };
}
