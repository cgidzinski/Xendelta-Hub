import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// Meal plans, their people and the shopping list made from them, through the real routes and models. Only storage is faked.
let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([
    () => import("./xenkitchen.js"),
    () => import("./xenkitchenPlan.js"),
    () => import("./xennote/index.js"),
    () => import("./feed/index.js"),
  ]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const as = (who: U) => ({ Authorization: `Bearer ${who.token}` });
const api = (who: U) => ({
  get: (url: string) => request(t.app).get(`/api/xenkitchen${url}`).set(as(who)),
  post: (url: string, body?: object) => request(t.app).post(`/api/xenkitchen${url}`).set(as(who)).send(body),
  put: (url: string, body: object) => request(t.app).put(`/api/xenkitchen${url}`).set(as(who)).send(body),
  del: (url: string) => request(t.app).delete(`/api/xenkitchen${url}`).set(as(who)),
});
const bookOf = async (who: U) => (await api(who).get("/books")).body.data.books[0]._id as string;
const recipe = async (who: U, bookId: string, title: string, ingredients: object[], servings: number | null = 4) => {
  const res = await api(who).post("/items", {
    book_id: bookId,
    title,
    servings,
    ingredients,
    steps: [{ text: "Cook it" }],
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data.item._id as string;
};
const planOf = async (who: U) => (await api(who).get("/plans")).body.data.plans[0]._id as string;
const meals = (who: U, planId: string, from: string, to: string) =>
  api(who).get(`/plans/${planId}/meals?from=${from}&to=${to}`);
const add = (who: U, planId: string, body: object) => api(who).post(`/plans/${planId}/meals`, body);
const TODAY = "2026-07-06";
const list = async (who: U, planId: string) => (await api(who).get(`/plans/${planId}/shopping`)).body.data;
const shopFor = (who: U, planId: string, ...ids: string[]) =>
  api(who).put(`/plans/${planId}/shopping/meals`, { meal_ids: ids });
const finish = (who: U, planId: string) => api(who).post(`/plans/${planId}/shopping/finish`);
const planned = async (who: U, planId: string, body: object) =>
  (await add(who, planId, body)).body.data.entry._id as string;
const join = (who: U, planId: string, ...people: U[]) =>
  api(who).post(`/plans/${planId}/people`, { userIds: people.map((p) => String(p.user._id)) });
const setup = async () => {
  const me = await createUser();
  const book = await bookOf(me);
  const plan = await planOf(me);
  return { me, book, plan };
};

describe("meal plans and their people", () => {
  it("gives everyone a plan, lets them make more, and keeps renaming for the owner", async () => {
    const { me, plan } = await setup();
    const friend = await createUser();
    const first = (await api(me).get("/plans")).body.data.plans;
    expect(first).toMatchObject([{ _id: plan, name: "My meal plan", owner_id: String(me.user._id) }]);
    expect(first[0].members.map((m: any) => m.user_id)).toEqual([String(me.user._id)]);

    const made = await api(me).post("/plans", { name: "  Cabin trip " });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const cabin = made.body.data.plan._id as string;
    expect((await api(me).get("/plans")).body.data.plans.map((p: any) => p.name)).toEqual([
      "My meal plan",
      "Cabin trip",
    ]);

    expect((await join(me, cabin, friend)).body.data.plan.members).toHaveLength(2);
    expect((await api(friend).get("/plans")).body.data.plans.map((p: any) => p.name)).toEqual(["Cabin trip"]);
    expect((await api(friend).put(`/plans/${cabin}`, { name: "Mine now" })).status).toBe(403);
    expect((await api(me).put(`/plans/${cabin}`, { name: "Cabin" })).body.data.plan.name).toBe("Cabin");
    expect((await api(me).post("/plans", { name: "" })).status).toBe(400);
  });

  it("lets anyone on a plan add and remove people, and hides it from everyone else", async () => {
    const { me, plan } = await setup();
    const [friend, third, stranger] = [await createUser(), await createUser(), await createUser()];
    await join(me, plan, friend);
    // Someone added can add others and plan meals, the same as whoever made the plan.
    expect((await join(friend, plan, third)).status).toBe(200);
    expect((await add(friend, plan, { date: TODAY, text: "Leftovers" })).status).toBe(201);
    expect((await api(third).del(`/plans/${plan}/people/${friend.user._id}`)).status).toBe(200);
    expect((await meals(friend, plan, TODAY, TODAY)).status).toBe(404);

    for (const res of [
      await meals(stranger, plan, TODAY, TODAY),
      await add(stranger, plan, { date: TODAY, text: "x" }),
      await api(stranger).get(`/plans/${plan}/shopping`),
      await join(stranger, plan, stranger),
      await api(stranger).put(`/plans/${plan}`, { name: "x" }),
    ]) {
      expect(res.status).toBe(404);
    }
    expect((await request(t.app).get("/api/xenkitchen/plans")).status).toBe(401);
  });

  it("hands the plan on when its owner leaves, and ends it when the last person does", async () => {
    const { me, plan } = await setup();
    const friend = await createUser();
    await join(me, plan, friend);
    await add(me, plan, { date: TODAY, text: "Leftovers" });
    expect((await api(me).del(`/plans/${plan}/people/${me.user._id}`)).status).toBe(200);
    const theirs = (await api(friend).get("/plans")).body.data.plans.find((p: any) => p._id === plan);
    expect(theirs.owner_id).toBe(String(friend.user._id));
    expect((await api(friend).put(`/plans/${plan}`, { name: "Ours" })).status).toBe(200);

    await api(friend).del(`/plans/${plan}/people/${friend.user._id}`);
    expect((await meals(friend, plan, TODAY, TODAY)).status).toBe(404);
    // They are never left without one.
    expect((await api(friend).get("/plans")).body.data.plans.map((p: any) => p.name)).toEqual(["My meal plan"]);
  });
});

describe("planning meals", () => {
  it("fills in any day with recipes or plain text, in the order of the day", async () => {
    const { me, book, plan } = await setup();
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);

    const a = await add(me, plan, { date: "2026-07-08", item_id: soup, slot: "dinner", servings: 2 });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.data.entry).toMatchObject({
      item_id: soup,
      title: "Soup",
      slot: "dinner",
      servings: 2,
      recipe_servings: 4,
    });
    const plain = await add(me, plan, { date: "2026-07-08", text: "  Leftovers  ", slot: "lunch" });
    expect(plain.body.data.entry).toMatchObject({ item_id: null, title: "Leftovers", slot: "lunch", servings: null });
    await add(me, plan, { date: "2026-07-08", text: "Snack" });
    await add(me, plan, { date: "2026-09-01", text: "Far ahead" });

    const day = (await meals(me, plan, "2026-07-06", "2026-07-12")).body.data.entries;
    expect(day.map((e: any) => [e.slot, e.title])).toEqual([
      ["lunch", "Leftovers"],
      ["dinner", "Soup"],
      ["", "Snack"],
    ]);

    const id = plain.body.data.entry._id as string;
    const moved = await api(me).put(`/plan/${id}`, { slot: "breakfast", date: "2026-07-09" });
    expect(moved.body.data.entry).toMatchObject({ slot: "breakfast", date: "2026-07-09", title: "Leftovers" });
    expect((await api(me).del(`/plan/${id}`)).status).toBe(200);
    expect((await meals(me, plan, "2026-07-09", "2026-07-09")).body.data.entries).toEqual([]);
  });

  it("refuses bad input, recipes the person can't open, and a thirteenth meal on a day", async () => {
    const { me, book, plan } = await setup();
    const other = await createUser();
    const soup = await recipe(me, book, "Soup", []);
    const theirs = await recipe(other, await bookOf(other), "Secret stew", []);
    expect((await add(me, plan, { date: "2026-07-08" })).status).toBe(400);
    expect((await add(me, plan, { date: "2026-07-08", item_id: soup, text: "Soup" })).status).toBe(400);
    expect((await add(me, plan, { date: "2026-07-08", text: "x", slot: "brunch" })).status).toBe(400);
    expect((await add(me, plan, { date: "2026-02-30", text: "x" })).status).toBe(400);
    expect((await add(me, plan, { date: "2026-07-08", item_id: theirs })).status).toBe(404);
    expect((await meals(me, plan, "2026-07-08", "2026-01-01")).status).toBe(400);
    for (let i = 0; i < 12; i++)
      expect((await add(me, plan, { date: "2026-07-10", text: `Meal ${i}` })).status).toBe(201);
    expect((await add(me, plan, { date: "2026-07-10", text: "One more" })).status).toBe(400);
  });

  it("drops a meal once its recipe is deleted", async () => {
    const { me, book, plan } = await setup();
    const soup = await recipe(me, book, "Soup", []);
    await add(me, plan, { date: "2026-07-08", item_id: soup });
    await api(me).del(`/items/${soup}`);
    expect((await meals(me, plan, "2026-07-06", "2026-07-12")).body.data.entries).toEqual([]);
  });

  it("copies a week onto another, and is safe to press twice", async () => {
    const { me, plan } = await setup();
    await add(me, plan, { date: "2026-06-01", text: "Eating out", slot: "dinner" });
    await add(me, plan, { date: "2026-06-07", text: "Roast" });
    await add(me, plan, { date: "2026-06-08", text: "Not this one" });
    const body = { from: "2026-06-01", to: "2026-06-15", days: 7 };
    expect((await api(me).post(`/plans/${plan}/copy`, body)).body.data.copied).toBe(2);
    expect((await api(me).post(`/plans/${plan}/copy`, body)).body.data.copied).toBe(0);
    const next = (await meals(me, plan, "2026-06-15", "2026-06-30")).body.data.entries;
    expect(next.map((e: any) => [e.date, e.title, e.slot])).toEqual([
      ["2026-06-15", "Eating out", "dinner"],
      ["2026-06-21", "Roast", ""],
    ]);
    expect((await api(me).post(`/plans/${plan}/copy`, { from: "2026-06-01", to: "2026-06-01" })).status).toBe(400);
  });
});

describe("recipes on a plan", () => {
  it("can be read by everyone on the plan while they are planned, and no longer", async () => {
    const { me, book, plan } = await setup();
    const friend = await createUser();
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);
    const other = await recipe(me, book, "Not planned", []);
    await join(me, plan, friend);
    expect((await api(friend).get(`/items/${soup}`)).status).toBe(404);

    const entry = (await add(me, plan, { date: TODAY, item_id: soup })).body.data.entry._id as string;
    const seen = await api(friend).get(`/items/${soup}`);
    expect(seen.status, JSON.stringify(seen.body)).toBe(200);
    expect(seen.body.data.item).toMatchObject({ title: "Soup", my_role: null });
    // Reading only, and only what is planned: not the rest of the book.
    expect((await api(friend).put(`/items/${soup}`, { title: "Mine" })).status).toBe(404);
    expect((await api(friend).del(`/items/${soup}`)).status).toBe(404);
    expect((await api(friend).get(`/items/${other}`)).status).toBe(404);

    await api(me).del(`/plan/${entry}`);
    expect((await api(friend).get(`/items/${soup}`)).status).toBe(404);
  });
});

describe("a plan's shopping list", () => {
  const tick = (who: U, plan: string, key: string, have = true) =>
    api(who).put(`/plans/${plan}/shopping/have`, { key, have });
  const extra = (who: U, plan: string, text: string) => api(who).post(`/plans/${plan}/shopping/extras`, { text });
  const doneExtra = (who: U, plan: string, id: string) =>
    api(who).put(`/plans/${plan}/shopping/extras/${id}`, { done: true });
  const exported = (who: U, plan: string) => api(who).post(`/plans/${plan}/shopping/export`, { title: "Shopping" });
  const pantry = async () => {
    const s = await setup();
    const pancakes = await recipe(s.me, s.book, "Pancakes", [
      { name: "flour", quantity: "2", unit: "cups" },
      { name: "eggs", quantity: "2", unit: "" },
      { name: "salt", quantity: "", unit: "" },
    ]);
    const bread = await recipe(s.me, s.book, "Bread", [
      { name: "Flour", quantity: "4", unit: "cup" },
      { name: "yeast", quantity: "1", unit: "tsp" },
    ]);
    const mon = await planned(s.me, s.plan, { date: TODAY, item_id: pancakes });
    const wed = await planned(s.me, s.plan, { date: "2026-07-08", item_id: pancakes, servings: 8 });
    const wedBread = await planned(s.me, s.plan, { date: "2026-07-08", item_id: bread });
    const friend = await createUser();
    await join(s.me, s.plan, friend);
    return { ...s, mon, wed, wedBread, friend };
  };
  const keyOf = async (who: U, plan: string, name: string) =>
    (await list(who, plan)).lines.find((l: any) => l.name.toLowerCase() === name).key as string;

  it("is for the meals picked, whichever days they are on, and adds up what they need", async () => {
    const { me, plan, mon, wed, wedBread, friend } = await pantry();
    expect(await list(me, plan)).toEqual({ open: false, meals: [], lines: [], have: [], extras: [] });

    // One of Wednesday's two recipes, and Monday's.
    expect((await shopFor(me, plan, wedBread, mon)).status).toBe(200);
    const made = await list(friend, plan);
    expect(made.open).toBe(true);
    expect(made.meals.map((m: any) => [m._id, m.title])).toEqual([
      [mon, "Pancakes"],
      [wedBread, "Bread"],
    ]);
    expect(made.lines).toMatchObject([
      { name: "eggs", quantity: "2" },
      { name: "flour", quantity: "6", unit: "cups", sources: ["Pancakes", "Bread"] },
      { name: "salt", quantity: "" },
      { name: "yeast", quantity: "1", unit: "tsp" },
    ]);

    // Changing the recipes of an open list keeps its ticks. A meal taken off the plan leaves the list.
    await tick(me, plan, await keyOf(me, plan, "eggs"));
    await shopFor(friend, plan, mon, wed);
    const changed = await list(me, plan);
    expect(changed.lines.find((l: any) => l.name === "eggs").quantity).toBe("6");
    expect(changed.have).toHaveLength(1);
    await api(me).del(`/plan/${mon}`);
    expect((await list(me, plan)).meals.map((m: any) => m._id)).toEqual([wed]);
  });

  it("refuses meals it can't shop for", async () => {
    const { me, plan, mon, wed } = await pantry();
    const text = await planned(me, plan, { date: TODAY, text: "Leftovers" });
    const other = await pantry();
    await api(me).put(`/plan/${wed}`, { bought: true });
    expect((await shopFor(me, plan)).status).toBe(400);
    for (const id of [text, wed, other.mon]) expect((await shopFor(me, plan, mon, id)).status).toBe(400);
    expect((await shopFor(other.me, plan, mon)).status).toBe(404);
    expect((await list(me, plan)).open).toBe(false);
  });

  it("is ticked and added to by anyone on the plan, two at once included", async () => {
    const { me, plan, mon, friend } = await pantry();
    expect((await extra(me, plan, "Too early")).status).toBe(409);
    await shopFor(me, plan, mon);
    const [eggs, salt] = [await keyOf(me, plan, "eggs"), await keyOf(me, plan, "salt")];
    const both = await Promise.all([tick(me, plan, eggs), tick(friend, plan, salt)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const added = await extra(friend, plan, "  Kitchen roll ");
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.data.extra._id as string;

    const mine = await list(me, plan);
    expect([...mine.have].sort()).toEqual([eggs, salt].sort());
    expect(mine.extras).toEqual([{ _id: id, text: "Kitchen roll", done: false }]);

    await tick(me, plan, eggs, false);
    expect((await doneExtra(me, plan, id)).status).toBe(200);
    const theirs = await list(friend, plan);
    expect(theirs.have).toEqual([salt]);
    expect(theirs.extras[0].done).toBe(true);
    expect((await api(me).del(`/plans/${plan}/shopping/extras/${id}`)).status).toBe(200);
    expect((await list(me, plan)).extras).toEqual([]);
  });

  it("finishes with every meal bought, ticked or not, and carries nothing over", async () => {
    const { me, plan, mon, wed, wedBread, friend } = await pantry();
    expect((await finish(me, plan)).status).toBe(409);
    await shopFor(me, plan, mon, wedBread);
    const eggs = await keyOf(me, plan, "eggs");
    await tick(me, plan, eggs);
    await extra(me, plan, "Soap");
    expect((await finish(await createUser(), plan)).status).toBe(404);
    expect((await finish(friend, plan)).body.data).toEqual({ bought: 2 });

    const entries = (await meals(me, plan, TODAY, "2026-07-12")).body.data.entries as any[];
    expect(entries.map((m) => [m._id, m.bought])).toEqual([
      [mon, true],
      [wed, false],
      [wedBread, true],
    ]);
    expect((await tick(me, plan, eggs)).status).toBe(409);
    await shopFor(me, plan, wed);
    expect(await list(me, plan)).toMatchObject({ have: [], extras: [], meals: [{ _id: wed }] });

    // Marked by mistake: a meal can be put back and shopped for again.
    await api(me).put(`/plan/${mon}`, { bought: false });
    expect((await shopFor(me, plan, mon)).status).toBe(200);
  });

  it("is discarded whole, with nothing marked as bought", async () => {
    const { me, plan, mon, friend } = await pantry();
    await shopFor(me, plan, mon);
    await tick(me, plan, await keyOf(me, plan, "eggs"));
    await extra(me, plan, "Soap");
    expect((await api(await createUser()).del(`/plans/${plan}/shopping`)).status).toBe(404);
    expect((await api(friend).del(`/plans/${plan}/shopping`)).status).toBe(200);
    expect(await list(me, plan)).toMatchObject({ open: false, meals: [], extras: [] });
    const entries = (await meals(me, plan, TODAY, "2026-07-12")).body.data.entries as any[];
    expect(entries.some((m) => m.bought)).toBe(false);
  });

  it("exports what is left to buy as a loose note of the caller's own", async () => {
    const { me, plan, mon, friend } = await pantry();
    await shopFor(me, plan, mon);
    await tick(me, plan, await keyOf(me, plan, "salt"));
    await extra(me, plan, "Wine");
    const res = await exported(me, plan);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const id = res.body.data.note_id as string;
    const read = (who: U) => request(t.app).get(`/api/xennote/notes/${id}`).set(as(who));
    const note = (await read(me)).body.data.note;
    expect(note).toMatchObject({ type: "checklist", title: "Shopping", labels: [], shared_with: 0 });
    expect(note.checklist.map((c: any) => [c.text, c.done])).toEqual([
      ["2 eggs", false],
      ["2 cups flour", false],
      ["Wine", false],
    ]);
    expect((await read(friend)).status).toBe(404);

    // Exporting again makes another note, and an all-ticked list has nothing to export.
    expect((await exported(me, plan)).body.data.note_id).not.toBe(id);
    const now = await list(me, plan);
    for (const l of now.lines) await tick(me, plan, l.key);
    await doneExtra(me, plan, now.extras[0]._id);
    expect((await exported(me, plan)).status).toBe(400);
  });
});

describe("finding the plan and the list from outside", () => {
  const overview = async (who: U, today = TODAY) =>
    (await api(who).get(`/plans/overview?today=${today}`)).body.data.plans as any[];
  const cards = async (who: U, today = TODAY) =>
    (await request(t.app).get(`/api/feed/attention?today=${today}`).set(as(who))).body.data.cards as any[];

  it("shows today's meals, and a list for as long as it is open", async () => {
    const { me, book, plan } = await setup();
    const friend = await createUser();
    await join(me, plan, friend);
    const pasta = await recipe(me, book, "Pasta", [
      { name: "spaghetti", quantity: "200", unit: "g" },
      { name: "garlic", quantity: "2", unit: "cloves" },
    ]);
    const id = await planned(me, plan, { date: TODAY, item_id: pasta, slot: "dinner" });
    expect(await overview(friend)).toMatchObject([
      { _id: plan, people: 2, today: [{ title: "Pasta", slot: "dinner", item_id: pasta }], shopping: null },
    ]);
    expect((await cards(friend)).map((c) => c.title)).toEqual(["Tonight: Pasta"]);

    await shopFor(me, plan, id);
    expect((await overview(friend))[0].shopping).toEqual({ got: 0, total: 2 });
    const mine = await cards(friend);
    expect(mine.map((c) => c.title)).toEqual(["Tonight: Pasta", "2 things to buy"]);
    expect(mine[0].link).toBe(`/internal/xenkitchen/${pasta}`);
    expect(mine[1].link).toBe(`/internal/xenkitchen/plan/shopping?plan=${plan}`);
    expect(mine.every((c) => c.count === 0)).toBe(true);

    // All ticked, but still open: someone has to finish it.
    for (const l of (await list(me, plan)).lines) {
      await api(friend).put(`/plans/${plan}/shopping/have`, { key: l.key, have: true });
    }
    expect((await overview(me))[0].shopping).toEqual({ got: 2, total: 2 });
    expect((await cards(me)).map((c) => c.title)).toEqual(["Tonight: Pasta", "Your shopping list is all ticked"]);

    await finish(me, plan);
    expect((await overview(me))[0].shopping).toBeNull();
    expect((await cards(me)).map((c) => c.title)).toEqual(["Tonight: Pasta"]);
    // Another day: nothing planned, so no meal card either.
    expect(await cards(me, "2026-07-07")).toEqual([]);
  });

  it("says what is next within a week, with the colour of each recipe's category", async () => {
    const { me, book, plan } = await setup();
    const categories = (await api(me).get(`/categories?book=${book}`)).body.data.categories as any[];
    const soup = await recipe(me, book, "Soup", []);
    expect((await api(me).put(`/items/${soup}`, { category_id: categories[0]._id })).status).toBe(200);
    expect((await overview(me))[0]).toMatchObject({ today: [], next: null });

    await add(me, plan, { date: "2026-07-13", text: "Too far away" });
    expect((await overview(me))[0].next).toBeNull();
    await add(me, plan, { date: "2026-07-09", text: "Leftovers" });
    await add(me, plan, { date: "2026-07-08", item_id: soup, slot: "lunch" });
    expect((await overview(me))[0]).toMatchObject({
      today: [],
      next: {
        date: "2026-07-08",
        meals: [{ title: "Soup", slot: "lunch", item_id: soup, color: categories[0].color }],
      },
    });
    const planned = (await meals(me, plan, TODAY, "2026-07-12")).body.data.entries as any[];
    expect(planned.map((m) => m.color)).toEqual([categories[0].color, null]);
  });
});
