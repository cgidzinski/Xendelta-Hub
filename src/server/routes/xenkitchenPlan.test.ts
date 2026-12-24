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
const list = (who: U, planId: string, today = TODAY) => api(who).post(`/plans/${planId}/shopping`, { today });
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
      await list(stranger, plan),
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
  const days = (who: U, plan: string, from: string, to: string, fresh = false) =>
    api(who).put(`/plans/${plan}/shopping/days${fresh ? "?fresh=1" : ""}`, { from, to });
  const notes = (who: U) => request(t.app).get("/api/xennote/notes").set(as(who));
  const note = (who: U, id: string) => request(t.app).get(`/api/xennote/notes/${id}`).set(as(who));
  const send = (who: U, plan: string, body: object = {}) =>
    api(who).post(`/plans/${plan}/shopping/send`, { today: TODAY, share: [], title: "Shopping", ...body });
  const pantry = async () => {
    const s = await setup();
    const pancakes = await recipe(s.me, s.book, "Pancakes", [
      { name: "flour", quantity: "2", unit: "cups" },
      { name: "eggs", quantity: "2", unit: "" },
      { name: "salt", quantity: "", unit: "" },
    ]);
    await add(s.me, s.plan, { date: "2026-07-06", item_id: pancakes });
    const lines = (await list(s.me, s.plan)).body.data.lines as Array<{ key: string; name: string }>;
    const key = (name: string) => lines.find((l) => l.name === name)!.key;
    const friend = await createUser();
    await join(s.me, s.plan, friend);
    return { ...s, pancakes, key, friend };
  };

  it("is for a week from today until other days are picked, and adds up what those days need", async () => {
    const { me, book, plan, pancakes } = await pantry();
    const bread = await recipe(me, book, "Bread", [
      { name: "Flour", quantity: "4", unit: "cup" },
      { name: "yeast", quantity: "1", unit: "tsp" },
    ]);
    await add(me, plan, { date: "2026-07-08", item_id: pancakes, servings: 8 });
    await add(me, plan, { date: "2026-07-12", item_id: bread });
    await add(me, plan, { date: "2026-07-13", item_id: bread });
    await add(me, plan, { date: "2026-07-07", text: "Leftovers" });

    const week = (await list(me, plan)).body.data;
    expect(week).toMatchObject({
      from: "2026-07-06",
      to: "2026-07-12",
      passed: false,
      meals: 3,
      have: [],
      extras: [],
      note: null,
    });
    expect(week.lines).toMatchObject([
      { name: "eggs", quantity: "6", unit: "", sources: ["Pancakes"] },
      { name: "flour", quantity: "10", unit: "cups", sources: ["Pancakes", "Bread"] },
      { name: "salt", quantity: "" },
      { name: "yeast", quantity: "1", unit: "tsp" },
    ]);

    expect((await days(me, plan, "2026-07-06", "2026-07-07")).status).toBe(200);
    const two = (await list(me, plan)).body.data;
    expect([two.from, two.to, two.meals]).toEqual(["2026-07-06", "2026-07-07", 1]);
    expect(two.lines.find((l: any) => l.name === "flour").quantity).toBe("2");
    expect((await days(me, plan, "2026-07-09", "2026-07-01")).status).toBe(400);
  });

  it("is ticked and added to by anyone on the plan, two at once included", async () => {
    const { me, plan, key, friend } = await pantry();
    const both = await Promise.all([tick(me, plan, key("eggs")), tick(friend, plan, key("salt"))]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const added = await extra(friend, plan, "  Kitchen roll ");
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.data.extra._id as string;

    const mine = (await list(me, plan)).body.data;
    expect([...mine.have].sort()).toEqual([key("eggs"), key("salt")].sort());
    expect(mine.extras).toEqual([{ _id: id, text: "Kitchen roll", done: false }]);

    await tick(me, plan, key("eggs"), false);
    expect((await api(me).put(`/plans/${plan}/shopping/extras/${id}`, { done: true })).status).toBe(200);
    const theirs = (await list(friend, plan)).body.data;
    expect(theirs.have).toEqual([key("salt")]);
    expect(theirs.extras[0].done).toBe(true);
    expect((await api(me).del(`/plans/${plan}/shopping/extras/${id}`)).status).toBe(200);
    expect((await list(me, plan)).body.data.extras).toEqual([]);
  });

  it("keeps ticks when the plan or the days change, and clears them for a new list", async () => {
    const { me, plan, pancakes, key } = await pantry();
    await tick(me, plan, key("eggs"));
    await extra(me, plan, "Wine");
    const bought = (await extra(me, plan, "Soap")).body.data.extra._id as string;
    await api(me).put(`/plans/${plan}/shopping/extras/${bought}`, { done: true });
    await add(me, plan, { date: "2026-07-07", item_id: pancakes });
    await days(me, plan, "2026-07-06", "2026-07-09");
    const after = (await list(me, plan)).body.data;
    expect(after.lines.find((l: any) => l.name === "eggs").quantity).toBe("4");
    expect(after.have).toEqual([key("eggs")]);

    // A fortnight on, those days are over.
    expect((await list(me, plan, "2026-07-20")).body.data).toMatchObject({ to: "2026-07-09", passed: true });
    await days(me, plan, "2026-07-20", "2026-07-26", true);
    const fresh = (await list(me, plan, "2026-07-20")).body.data;
    expect(fresh).toMatchObject({ from: "2026-07-20", passed: false, have: [], lines: [] });
    expect(fresh.extras.map((e: any) => e.text)).toEqual(["Wine"]);
  });

  it("exports what is left to buy as a note for the people picked", async () => {
    const { me, plan, key, friend } = await pantry();
    const shopper = await createUser();
    await tick(me, plan, key("salt"));
    await extra(me, plan, "Wine");

    const res = await send(me, plan, { share: [String(shopper.user._id)] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.made).toBe(true);
    const id = res.body.data.note_id as string;

    const mine = (await note(me, id)).body.data.note;
    expect(mine).toMatchObject({ type: "checklist", title: "Shopping", labels: ["Shopping"], shared_with: 1 });
    expect(mine.checklist.map((c: any) => c.text)).toEqual(["2 eggs", "2 cups flour", "Wine"]);
    expect(mine.source).toEqual({ app: "xenkitchen", plan_id: plan, from: "2026-07-06", to: "2026-07-12" });

    // The shopper can open and tick it, but gets no link into a plan they are not on. Others on the plan don't get it.
    expect((await note(shopper, id)).body.data.note).toMatchObject({ can_edit: true, source: null });
    expect((await note(friend, id)).status).toBe(404);
    expect((await list(me, plan)).body.data.note).toEqual({ id, changes: 0 });
    expect((await list(friend, plan)).body.data.note).toBeNull();
  });

  it("brings the same note up to date, keeping ticks and what was typed by hand", async () => {
    const { me, book, plan, pancakes } = await pantry();
    const id = (await send(me, plan)).body.data.note_id as string;
    const before = (await note(me, id)).body.data.note.checklist as Array<{ _id: string; text: string }>;

    // In the shop: eggs are ticked in the note, and wine is typed in.
    const edited = [...before.map((c) => ({ ...c, done: c.text === "2 eggs" })), { text: "wine", done: false }];
    const put = await request(t.app).put(`/api/xennote/notes/${id}`).set(as(me)).send({ checklist: edited });
    expect(put.status, JSON.stringify(put.body)).toBe(200);

    // Back home the plan changes: pancakes twice, and a soup.
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);
    await add(me, plan, { date: "2026-07-07", item_id: pancakes });
    await add(me, plan, { date: "2026-07-08", item_id: soup });
    expect((await list(me, plan)).body.data.note).toEqual({ id, changes: 3 });

    expect((await send(me, plan)).body.data).toEqual({ note_id: id, made: false });
    const after = (await note(me, id)).body.data.note.checklist;
    expect(after.map((c: any) => [c.text, c.done])).toEqual([
      ["4 eggs", true],
      ["4 cups flour", false],
      ["salt", false],
      ["wine", false],
      ["1 l stock", false],
    ]);
    expect((await notes(me)).body.data.notes).toHaveLength(1);
  });

  it("gives each person their own export, starts again when a note was deleted, and refuses an empty list", async () => {
    const { me, plan, key, friend } = await pantry();
    const first = (await send(me, plan)).body.data.note_id as string;
    const theirs = await send(friend, plan);
    expect(theirs.body.data.made).toBe(true);
    expect(theirs.body.data.note_id).not.toBe(first);
    expect((await list(me, plan)).body.data.note.id).toBe(first);

    await request(t.app).delete(`/api/xennote/notes/${first}`).set(as(me));
    expect((await list(me, plan)).body.data.note).toBeNull();
    for (const name of ["flour", "eggs", "salt"]) await tick(me, plan, key(name));
    expect((await send(me, plan)).status).toBe(400);
    await tick(me, plan, key("salt"), false);
    const second = await send(me, plan);
    expect(second.body.data.made).toBe(true);
    expect(second.body.data.note_id).not.toBe(first);
  });
});

describe("finding the plan and the list from outside", () => {
  const overview = async (who: U, today = TODAY) =>
    (await api(who).get(`/plans/overview?today=${today}`)).body.data.plans as any[];
  const cards = async (who: U, today = TODAY) =>
    (await request(t.app).get(`/api/feed/attention?today=${today}`).set(as(who))).body.data.cards as any[];

  it("shows today's meals, and a list only once it is made and until it is all got or discarded", async () => {
    const { me, book, plan } = await setup();
    const friend = await createUser();
    await join(me, plan, friend);
    const pasta = await recipe(me, book, "Pasta", [
      { name: "spaghetti", quantity: "200", unit: "g" },
      { name: "garlic", quantity: "2", unit: "cloves" },
    ]);
    await add(me, plan, { date: TODAY, item_id: pasta, slot: "dinner" });

    // Planned, but nobody has made a list: the preview says so and nothing points at a list.
    expect((await list(me, plan)).body.data.started).toBe(false);
    expect(await overview(friend)).toMatchObject([
      { _id: plan, people: 2, today: [{ title: "Pasta", slot: "dinner", item_id: pasta }], shopping: null },
    ]);
    expect((await cards(friend)).map((c) => c.title)).toEqual(["Tonight: Pasta"]);

    await api(me).put(`/plans/${plan}/shopping/days`, { from: TODAY, to: "2026-07-12" });
    expect((await list(me, plan)).body.data.started).toBe(true);
    expect((await overview(friend))[0].shopping).toEqual({ from: TODAY, to: "2026-07-12", to_buy: 2, total: 2 });
    const mine = await cards(friend);
    expect(mine.map((c) => c.title)).toEqual(["Tonight: Pasta", "2 things to buy"]);
    expect(mine[0].link).toBe(`/internal/xenkitchen/${pasta}`);
    expect(mine[1].link).toBe(`/internal/xenkitchen/plan/shopping?plan=${plan}`);
    expect(mine.every((c) => c.count === 0)).toBe(true);

    // All got: the list is finished, so it stops being pointed at.
    const { lines } = (await list(me, plan)).body.data;
    for (const l of lines) await api(friend).put(`/plans/${plan}/shopping/have`, { key: l.key, have: true });
    expect((await overview(me))[0].shopping).toBeNull();
    expect((await cards(me)).map((c) => c.title)).toEqual(["Tonight: Pasta"]);

    // Something left again, then discarded: gone for everyone, and the meals stay planned.
    await api(me).put(`/plans/${plan}/shopping/have`, { key: lines[0].key, have: false });
    expect((await overview(me))[0].shopping).toMatchObject({ to_buy: 1, total: 2 });
    const stranger = await createUser();
    expect((await api(stranger).del(`/plans/${plan}/shopping`)).status).toBe(404);
    expect((await api(friend).del(`/plans/${plan}/shopping`)).status).toBe(200);
    expect((await overview(me))[0].shopping).toBeNull();
    const after = (await list(me, plan)).body.data;
    expect(after).toMatchObject({ started: false, have: [], extras: [], meals: 1 });
    // Another day: nothing planned, so no meal card either.
    expect(await cards(me, "2026-07-07")).toEqual([]);
  });
});
