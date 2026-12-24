import { describe, it, expect } from "vitest";
import { buildShoppingList, shoppingChanges, shoppingLineText, type PlannedMeal, type ShoppingLine } from "./shopping";

const meal = (
  title: string,
  ingredients: Array<[string, string, string]>,
  servings: number | null = null,
  recipeServings: number | null = null,
): PlannedMeal => ({
  title,
  servings,
  recipeServings,
  ingredients: ingredients.map(([quantity, unit, name]) => ({ quantity, unit, name })),
});
const texts = (meals: PlannedMeal[]) => buildShoppingList(meals).map(shoppingLineText);

describe("buildShoppingList", () => {
  it("adds the same ingredient in the same unit across meals, and sorts by name", () => {
    const list = texts([
      meal("Pancakes", [
        ["1 1/2", "cups", "flour"],
        ["2", "", "eggs"],
      ]),
      meal("Bread", [
        ["2", "cups", "Flour"],
        ["1", "tsp", "salt"],
      ]),
    ]);
    expect(list).toEqual(["2 eggs", "3½ cups flour", "1 tsp salt"]);
  });

  it("scales a recipe to the servings planned", () => {
    expect(
      texts([
        meal(
          "Soup",
          [
            ["2", "cups", "stock"],
            ["1", "", "onion"],
          ],
          8,
          4,
        ),
      ]),
    ).toEqual(["2 onion", "4 cups stock"]);
    expect(texts([meal("Soup", [["2", "cups", "stock"]], 2, 4)])).toEqual(["1 cup stock"]);
  });

  it("uses the recipe as written when either servings figure is missing", () => {
    expect(texts([meal("A", [["3", "", "eggs"]], 6, null)])).toEqual(["3 eggs"]);
    expect(texts([meal("B", [["3", "", "eggs"]], null, 4)])).toEqual(["3 eggs"]);
    expect(texts([meal("C", [["3", "", "eggs"]], 0, 4)])).toEqual(["3 eggs"]);
  });

  it("counts a recipe planned twice twice", () => {
    expect(texts([meal("Pasta", [["200", "g", "pasta"]]), meal("Pasta", [["200", "g", "pasta"]])])).toEqual([
      "400 g pasta",
    ]);
  });

  it("treats unit spellings as the same, but different units as different lines", () => {
    expect(
      texts([
        meal("A", [["1", "cup", "milk"]]),
        meal("B", [["2", "cups", "milk"]]),
        meal("C", [["1", "Tablespoons", "sugar"]]),
        meal("D", [["2", "tbsp", "sugar"]]),
      ]),
    ).toEqual(["3 cups milk", "3 tbsp sugar"]);
    expect(texts([meal("A", [["1", "cup", "milk"]]), meal("B", [["200", "ml", "milk"]])])).toEqual([
      "1 cup milk",
      "200 ml milk",
    ]);
  });

  it("adds fractions, and takes the larger end of a range so there's enough", () => {
    expect(texts([meal("A", [["1/2", "cup", "oil"]]), meal("B", [["¼", "cup", "oil"]])])).toEqual(["¾ cup oil"]);
    expect(texts([meal("A", [["2-3", "", "carrots"]])])).toEqual(["3 carrots"]);
  });

  it("keeps an ingredient with no amount, and doesn't let it spoil one that has", () => {
    expect(
      texts([
        meal("A", [
          ["", "", "salt"],
          ["a pinch", "", "pepper"],
        ]),
      ]),
    ).toEqual(["pepper", "salt"]);
    expect(texts([meal("A", [["2", "", "eggs"]]), meal("B", [["", "", "eggs"]])])).toEqual(["2 eggs"]);
  });

  it("lists which recipes each line is for, once each", () => {
    const list = buildShoppingList([
      meal("Pancakes", [
        ["1", "cup", "flour"],
        ["1", "cup", "flour"],
      ]),
      meal("Bread", [["2", "cup", "flour"]]),
      meal("Pancakes", [["1", "cup", "flour"]]),
    ]);
    expect(list).toEqual([
      { key: "flour|cup", name: "flour", quantity: "5", unit: "cups", sources: ["Pancakes", "Bread"] },
    ]);
  });

  it("skips blank ingredients, and gives nothing for no meals", () => {
    expect(
      texts([
        meal("A", [
          ["1", "cup", "  "],
          ["", "", ""],
        ]),
      ]),
    ).toEqual([]);
    expect(buildShoppingList([])).toEqual([]);
  });
});

describe("the same thing written two ways", () => {
  const meal = (title: string, name: string, quantity: string) => ({
    title,
    servings: null,
    recipeServings: null,
    ingredients: [{ name, quantity, unit: "" }],
  });

  it("adds a singular and a plural together, and shows the plural", () => {
    const lines = buildShoppingList([meal("Chilli", "Lemon", "1"), meal("Traybake", "lemons", "2")]);
    expect(lines).toHaveLength(1);
    expect(shoppingLineText(lines[0])).toBe("3 lemons");
    expect(lines[0].sources).toEqual(["Chilli", "Traybake"]);
  });

  it("handles -oes and -ies, and leaves words that only look plural alone", () => {
    const names = (a: string, b: string) => buildShoppingList([meal("A", a, "1"), meal("B", b, "1")]).length;
    expect(names("tomato", "tomatoes")).toBe(1);
    expect(names("berry", "berries")).toBe(1);
    expect(names("hummus", "hummu")).toBe(2);
    expect(names("couscous", "couscou")).toBe(2);
  });

  it("gives a line a key that stays the same when the amount changes", () => {
    const [one] = buildShoppingList([meal("A", "Eggs", "2")]);
    const [more] = buildShoppingList([meal("A", "eggs", "2"), meal("B", "egg", "4")]);
    expect(more.key).toBe(one.key);
  });
});

describe("shoppingChanges", () => {
  const line = (name: string, quantity = "1"): ShoppingLine => ({
    key: `${name}|`,
    name,
    quantity,
    unit: "",
    sources: [],
  });
  const sent = (name: string, id: string, quantity = "1") => ({
    key: `${name}|`,
    item_id: id,
    text: `${quantity} ${name}`,
  });
  const item = (id: string, text: string, done = false) => ({ _id: id, text, done });

  it("adds what is new and leaves everything else alone", () => {
    const c = shoppingChanges(
      [line("eggs"), line("milk")],
      [sent("eggs", "a")],
      [item("a", "1 eggs"), item("z", "wine")],
    );
    expect(c.add.map((l) => l.name)).toEqual(["milk"]);
    expect([c.rewrite, c.remove]).toEqual([[], []]);
    expect(c.count).toBe(1);
  });

  it("rewrites a line whose amount changed, even when it is ticked, but not one reworded by hand", () => {
    const now = [line("eggs", "6"), line("milk", "2")];
    const before = [sent("eggs", "a"), sent("milk", "b")];
    const c = shoppingChanges(now, before, [item("a", "1 eggs", true), item("b", "oat milk")]);
    expect(c.rewrite.map((r) => [r.item_id, r.line.quantity])).toEqual([["a", "6"]]);
  });

  it("takes out a line no longer needed only while nobody ticked or reworded it", () => {
    const before = [sent("eggs", "a"), sent("milk", "b"), sent("rice", "c")];
    const c = shoppingChanges([], before, [item("a", "1 eggs"), item("b", "1 milk", true), item("c", "brown rice")]);
    expect(c.remove.map((r) => r.item_id)).toEqual(["a"]);
  });

  it("does not put back a line someone removed from the note", () => {
    const c = shoppingChanges([line("eggs")], [sent("eggs", "a")], []);
    expect(c.count).toBe(0);
  });
});
