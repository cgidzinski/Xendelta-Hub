import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// The meal plan and the shopping list made from it, through the real routes and models. Only storage is faked.
let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([
    () => import("./xenkitchen.js"),
    () => import("./xenkitchenPlan.js"),
    () => import("./xennote/index.js"),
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
const plan = (who: U, bookId: string, from: string, to: string) =>
  api(who).get(`/books/${bookId}/plan?from=${from}&to=${to}`);
const add = (who: U, bookId: string, body: object) => api(who).post(`/books/${bookId}/plan`, body);
const list = (who: U, bookId: string, from: string, to: string) =>
  api(who).post(`/books/${bookId}/plan/shopping-list`, { from, to });

describe("planning meals", () => {
  it("adds a recipe to a day, lists the range in date order, and changes or removes an entry", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const pancakes = await recipe(me, book, "Pancakes", [{ name: "flour", quantity: "2", unit: "cups" }]);
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);

    const a = await add(me, book, { date: "2026-03-05", item_id: soup, servings: 6 });
    expect(a.status, JSON.stringify(a.body)).toBe(201);
    expect(a.body.data.entry).toMatchObject({ date: "2026-03-05", title: "Soup", servings: 6, recipe_servings: 4 });
    await add(me, book, { date: "2026-03-02", item_id: pancakes });
    await add(me, book, { date: "2026-03-20", item_id: pancakes }); // outside the range below

    const week = (await plan(me, book, "2026-03-02", "2026-03-08")).body.data.entries;
    expect(week.map((e: any) => [e.date, e.title])).toEqual([
      ["2026-03-02", "Pancakes"],
      ["2026-03-05", "Soup"],
    ]);
    expect(week[0].servings).toBeNull();

    const id = a.body.data.entry._id;
    const moved = await api(me).put(`/plan/${id}`, { date: "2026-03-03", servings: 2 });
    expect(moved.body.data.entry).toMatchObject({ date: "2026-03-03", servings: 2 });
    expect((await api(me).put(`/plan/${id}`, { servings: null })).body.data.entry.servings).toBeNull();

    expect((await api(me).del(`/plan/${id}`)).status).toBe(200);
    expect((await plan(me, book, "2026-03-02", "2026-03-08")).body.data.entries).toHaveLength(1);
    expect((await api(me).del(`/plan/${id}`)).status).toBe(404);
  });

  it("refuses bad dates, ranges and servings", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const item = await recipe(me, book, "Rice", []);
    for (const date of ["2026-3-5", "tomorrow", "2026-02-30", "2026-13-01", ""]) {
      expect((await add(me, book, { date, item_id: item })).status, date).toBe(400);
    }
    for (const servings of [0, -1, 0.1, 5000, "four"]) {
      expect((await add(me, book, { date: "2026-03-05", item_id: item, servings })).status, String(servings)).toBe(400);
    }
    expect((await add(me, book, { date: "2026-03-05" })).status).toBe(400);
    expect((await plan(me, book, "2026-03-08", "2026-03-02")).status).toBe(400); // end before start
    expect((await plan(me, book, "2026-01-01", "2026-04-01")).status).toBe(400); // more than 62 days
    expect((await plan(me, book, "2026-03-02", "nope")).status).toBe(400);
    expect((await api(me).put(`/plan/${"a".repeat(24)}`, {})).status).toBe(400); // nothing to change
    expect((await plan(me, book, "2026-03-01", "2026-04-30")).status).toBe(200); // exactly 61 days is fine
  });

  it("only takes a recipe that is in this book, and no more than 12 meals a day", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const other = (await api(me).post("/books", { name: "Other" })).body.data.book._id as string;
    const here = await recipe(me, book, "Here", []);
    const there = await recipe(me, other, "There", []);
    expect((await add(me, book, { date: "2026-03-05", item_id: there })).status).toBe(404);
    for (let i = 0; i < 12; i++) expect((await add(me, book, { date: "2026-03-05", item_id: here })).status).toBe(201);
    const full = await add(me, book, { date: "2026-03-05", item_id: here });
    expect(full.status).toBe(400);
    expect(full.body.message).toMatch(/up to 12/);
    expect((await add(me, book, { date: "2026-03-06", item_id: here })).status).toBe(201);
  });

  it("drops an entry once its recipe is deleted or moved to another book", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const other = (await api(me).post("/books", { name: "Other" })).body.data.book._id as string;
    const gone = await recipe(me, book, "Gone", []);
    const moved = await recipe(me, book, "Moved", []);
    const kept = await recipe(me, book, "Kept", []);
    for (const id of [gone, moved, kept]) await add(me, book, { date: "2026-03-05", item_id: id });

    await api(me).del(`/items/${gone}`);
    const move = await api(me).put(`/items/${moved}/move`, { book_id: other });
    expect(move.status, JSON.stringify(move.body)).toBe(200);
    expect((await plan(me, book, "2026-03-05", "2026-03-05")).body.data.entries.map((e: any) => e.title)).toEqual([
      "Kept",
    ]);
  });
});

describe("who can see and change a plan", () => {
  it("is shared with the book: editors change it, viewers read it, strangers see nothing", async () => {
    const [owner, editor, viewer, stranger] = await Promise.all([
      createUser(),
      createUser(),
      createUser(),
      createUser(),
    ]);
    const book = await bookOf(owner);
    const item = await recipe(owner, book, "Stew", [{ name: "beef", quantity: "500", unit: "g" }]);
    for (const [who, role] of [
      [editor, "editor"],
      [viewer, "viewer"],
    ] as const) {
      const added = await api(owner).post(`/books/${book}/members`, { userIds: [String(who.user._id)], role });
      expect(added.status, JSON.stringify(added.body)).toBe(200);
    }
    const entry = (await add(owner, book, { date: "2026-03-05", item_id: item })).body.data.entry._id;

    expect((await add(editor, book, { date: "2026-03-06", item_id: item })).status).toBe(201);
    expect((await plan(viewer, book, "2026-03-01", "2026-03-31")).body.data.entries).toHaveLength(2);
    expect((await list(viewer, book, "2026-03-01", "2026-03-31")).status).toBe(200);

    expect((await add(viewer, book, { date: "2026-03-07", item_id: item })).status).toBe(403);
    expect((await api(viewer).put(`/plan/${entry}`, { servings: 3 })).status).toBe(403);
    expect((await api(viewer).del(`/plan/${entry}`)).status).toBe(403);

    expect((await plan(stranger, book, "2026-03-01", "2026-03-31")).status).toBe(404);
    expect((await add(stranger, book, { date: "2026-03-07", item_id: item })).status).toBe(404);
    expect((await list(stranger, book, "2026-03-01", "2026-03-31")).status).toBe(404);
    expect((await api(stranger).put(`/plan/${entry}`, { servings: 3 })).status).toBe(404);
    expect((await api(stranger).del(`/plan/${entry}`)).status).toBe(404);
    expect((await plan(owner, book, "2026-03-01", "2026-03-31")).body.data.entries).toHaveLength(2); // nothing changed
  });

  it("needs sign-in", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    expect((await request(t.app).get(`/api/xenkitchen/books/${book}/plan?from=2026-03-01&to=2026-03-02`)).status).toBe(
      401,
    );
    expect(
      (
        await request(t.app)
          .post(`/api/xenkitchen/books/${book}/plan/shopping-list`)
          .send({ from: "2026-03-01", to: "2026-03-02" })
      ).status,
    ).toBe(401);
  });
});

describe("the shopping list", () => {
  it("adds up the planned meals, scaled to the servings planned, for just the days asked for", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const pancakes = await recipe(
      me,
      book,
      "Pancakes",
      [
        { name: "flour", quantity: "1 1/2", unit: "cups" },
        { name: "eggs", quantity: "2", unit: "" },
        { name: "salt", quantity: "", unit: "" },
      ],
      4,
    );
    const bread = await recipe(
      me,
      book,
      "Bread",
      [
        { name: "Flour", quantity: "3", unit: "cups" },
        { name: "yeast", quantity: "1", unit: "tsp" },
      ],
      2,
    );
    await add(me, book, { date: "2026-03-02", item_id: pancakes, servings: 8 }); // double: 3 cups flour, 4 eggs
    await add(me, book, { date: "2026-03-04", item_id: bread }); // as written: 3 cups flour
    await add(me, book, { date: "2026-03-30", item_id: bread }); // outside the range

    const res = await list(me, book, "2026-03-02", "2026-03-08");
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data).toMatchObject({ from: "2026-03-02", to: "2026-03-08", meals: 2 });
    expect(res.body.data.lines).toMatchObject([
      { name: "eggs", quantity: "4", unit: "", sources: ["Pancakes"] },
      { name: "flour", quantity: "6", unit: "cups", sources: ["Pancakes", "Bread"] },
      { name: "salt", quantity: "", unit: "", sources: ["Pancakes"] },
      { name: "yeast", quantity: "1", unit: "tsp", sources: ["Bread"] },
    ]);
  });

  it("is empty for a range with no meals, and doesn't store anything", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const res = await list(me, book, "2026-03-02", "2026-03-08");
    expect(res.body.data).toEqual({
      from: "2026-03-02",
      to: "2026-03-08",
      meals: 0,
      lines: [],
      have: [],
      extras: [],
      note: null,
    });
    expect((await list(me, book, "2026-03-08", "2026-03-02")).status).toBe(400);
  });
});

describe("copying a week's plan", () => {
  const copy = (who: U, bookId: string, from: string, to: string) =>
    api(who).post(`/books/${bookId}/plan/copy`, { from, to });

  it("repeats every meal a week later, with its servings, and is safe to press twice", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const soup = await recipe(me, book, "Soup", []);
    const rice = await recipe(me, book, "Rice", []);
    await add(me, book, { date: "2026-03-02", item_id: soup, servings: 6 });
    await add(me, book, { date: "2026-03-02", item_id: rice });
    await add(me, book, { date: "2026-03-08", item_id: soup });

    const first = await copy(me, book, "2026-03-02", "2026-03-09");
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    expect(first.body.data).toEqual({ copied: 3, skipped: 0 });
    const next = (await plan(me, book, "2026-03-09", "2026-03-15")).body.data.entries;
    expect(next.map((e: any) => [e.date, e.title, e.servings])).toEqual([
      ["2026-03-09", "Soup", 6],
      ["2026-03-09", "Rice", null],
      ["2026-03-15", "Soup", null],
    ]);
    // The original week is untouched, and a second press adds nothing.
    expect((await plan(me, book, "2026-03-02", "2026-03-08")).body.data.entries).toHaveLength(3);
    expect((await copy(me, book, "2026-03-02", "2026-03-09")).body.data).toEqual({ copied: 0, skipped: 3 });
    expect((await plan(me, book, "2026-03-09", "2026-03-15")).body.data.entries).toHaveLength(3);
  });

  it("is for editors only, and refuses copying a week onto itself", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const book = await bookOf(owner);
    expect((await copy(owner, book, "2026-03-02", "2026-03-02")).status).toBe(400);
    expect((await copy(stranger, book, "2026-03-02", "2026-03-09")).status).toBe(404);
  });
});

describe("meals without a recipe, and times of day", () => {
  it("plans a line of text beside recipes, in the order of the day, and leaves it off the shopping list", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);
    const day = "2026-05-04";

    expect((await add(me, book, { date: day, item_id: soup, slot: "dinner" })).status).toBe(201);
    const plain = await add(me, book, { date: day, text: "  Leftovers  ", slot: "lunch" });
    expect(plain.status, JSON.stringify(plain.body)).toBe(201);
    expect(plain.body.data.entry).toMatchObject({ item_id: null, title: "Leftovers", slot: "lunch", servings: null });
    await add(me, book, { date: day, text: "Snack" });

    const entries = (await plan(me, book, day, day)).body.data.entries;
    expect(entries.map((e: any) => [e.slot, e.title])).toEqual([
      ["lunch", "Leftovers"],
      ["dinner", "Soup"],
      ["", "Snack"],
    ]);

    const moved = await api(me).put(`/plan/${plain.body.data.entry._id}`, { slot: "breakfast", date: "2026-05-05" });
    expect(moved.body.data.entry).toMatchObject({ slot: "breakfast", date: "2026-05-05", title: "Leftovers" });

    const shop = (await list(me, book, day, "2026-05-10")).body.data;
    expect(shop.meals).toBe(1);
    expect(shop.lines.map((l: any) => l.name)).toEqual(["stock"]);
  });

  it("needs a recipe or some text, not both and not neither", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const soup = await recipe(me, book, "Soup", []);
    expect((await add(me, book, { date: "2026-05-04" })).status).toBe(400);
    expect((await add(me, book, { date: "2026-05-04", item_id: soup, text: "Soup" })).status).toBe(400);
    expect((await add(me, book, { date: "2026-05-04", text: "x", slot: "brunch" })).status).toBe(400);
  });

  it("copies text meals and times with the week", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    await add(me, book, { date: "2026-06-01", text: "Eating out", slot: "dinner" });
    const body = { from: "2026-06-01", to: "2026-06-08" };
    expect((await api(me).post(`/books/${book}/plan/copy`, body)).body.data.copied).toBe(1);
    expect((await api(me).post(`/books/${book}/plan/copy`, body)).body.data.copied).toBe(0);
    const next = (await plan(me, book, "2026-06-08", "2026-06-14")).body.data.entries;
    expect(next).toMatchObject([{ date: "2026-06-08", title: "Eating out", slot: "dinner", item_id: null }]);
  });
});

describe("a shopping list shared by the book", () => {
  const days = { from: "2026-07-06", to: "2026-07-09" };
  const tick = (who: U, book: string, key: string, have = true, range = days) =>
    api(who).put(`/books/${book}/plan/shopping-list/have`, { ...range, key, have });
  const extra = (who: U, book: string, text: string) =>
    api(who).post(`/books/${book}/plan/shopping-list/extras`, { ...days, text });
  const notes = (who: U) => request(t.app).get("/api/xennote/notes").set(as(who));
  const note = (who: U, id: string) => request(t.app).get(`/api/xennote/notes/${id}`).set(as(who));
  const send = (who: U, book: string, body: object = {}) =>
    api(who).post(`/books/${book}/plan/shopping-list/send`, { ...days, share: [], title: "Shopping", ...body });
  const setup = async () => {
    const me = await createUser();
    const book = await bookOf(me);
    const pancakes = await recipe(me, book, "Pancakes", [
      { name: "flour", quantity: "2", unit: "cups" },
      { name: "eggs", quantity: "2", unit: "" },
      { name: "salt", quantity: "", unit: "" },
    ]);
    await add(me, book, { date: "2026-07-06", item_id: pancakes });
    const lines = (await list(me, book, days.from, days.to)).body.data.lines as Array<{ key: string; name: string }>;
    const key = (name: string) => lines.find((l) => l.name === name)!.key;
    const viewer = await createUser();
    await api(me).post(`/books/${book}/members`, { userIds: [String(viewer.user._id)], role: "viewer" });
    return { me, book, pancakes, key, viewer };
  };

  it("covers just the days asked for, and each run of days is its own list", async () => {
    const { me, book, pancakes, key } = await setup();
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);
    await add(me, book, { date: "2026-07-10", item_id: soup });

    const four = (await list(me, book, days.from, days.to)).body.data;
    expect([four.meals, four.lines.map((l: any) => l.name)]).toEqual([1, ["eggs", "flour", "salt"]]);
    const one = { from: "2026-07-10", to: "2026-07-10" };
    expect((await list(me, book, one.from, one.to)).body.data.lines.map((l: any) => l.name)).toEqual(["stock"]);

    await tick(me, book, key("eggs"));
    const stock = (await list(me, book, one.from, one.to)).body.data.lines[0].key;
    await tick(me, book, stock, true, one);
    expect((await list(me, book, days.from, days.to)).body.data.have).toEqual([key("eggs")]);
    expect((await list(me, book, one.from, one.to)).body.data.have).toEqual([stock]);

    const lists = (await api(me).get(`/books/${book}/plan/shopping-lists`)).body.data.lists;
    expect(lists).toEqual([
      { ...one, total: 1, got: 1 },
      { ...days, total: 3, got: 1 },
    ]);
    expect(pancakes).toBeTruthy();
  });

  it("is ticked and added to by anyone in the book, viewers included, and nobody else", async () => {
    const { me, book, key, viewer } = await setup();
    const stranger = await createUser();

    // Two people ticking at the same moment both count.
    const both = await Promise.all([tick(me, book, key("eggs")), tick(viewer, book, key("salt"))]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const added = await extra(viewer, book, "  Kitchen roll ");
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    const id = added.body.data.extra._id as string;

    const mine = (await list(me, book, days.from, days.to)).body.data;
    expect([...mine.have].sort()).toEqual([key("eggs"), key("salt")].sort());
    expect(mine.extras).toEqual([{ _id: id, text: "Kitchen roll", done: false }]);

    await tick(me, book, key("eggs"), false);
    expect((await api(me).put(`/books/${book}/plan/shopping-list/extras/${id}`, { done: true })).status).toBe(200);
    const theirs = (await list(viewer, book, days.from, days.to)).body.data;
    expect(theirs.have).toEqual([key("salt")]);
    expect(theirs.extras[0].done).toBe(true);

    expect((await api(me).del(`/books/${book}/plan/shopping-list/extras/${id}`)).status).toBe(200);
    expect((await list(me, book, days.from, days.to)).body.data.extras).toEqual([]);

    expect((await list(stranger, book, days.from, days.to)).status).toBe(404);
    expect((await tick(stranger, book, key("eggs"))).status).toBe(404);
    expect((await extra(stranger, book, "x")).status).toBe(404);
    expect((await api(stranger).get(`/books/${book}/plan/shopping-lists`)).status).toBe(404);
  });

  it("keeps ticks when the plan changes", async () => {
    const { me, book, pancakes, key } = await setup();
    await tick(me, book, key("eggs"));
    await add(me, book, { date: "2026-07-07", item_id: pancakes });
    const after = (await list(me, book, days.from, days.to)).body.data;
    expect(after.lines.find((l: any) => l.name === "eggs").quantity).toBe("4");
    expect(after.have).toEqual([key("eggs")]);
  });

  it("exports what is left to buy as a note for the people picked", async () => {
    const { me, book, key } = await setup();
    const shopper = await createUser();
    const stranger = await createUser();
    await tick(me, book, key("salt"));
    await extra(me, book, "Wine");

    const res = await send(me, book, { share: [String(shopper.user._id)] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.made).toBe(true);
    const id = res.body.data.note_id as string;

    const mine = (await note(me, id)).body.data.note;
    expect(mine).toMatchObject({ type: "checklist", title: "Shopping", labels: ["Shopping"], shared_with: 1 });
    expect(mine.checklist.map((c: any) => c.text)).toEqual(["2 eggs", "2 cups flour", "Wine"]);
    expect(mine.source).toEqual({ app: "xenkitchen", book_id: book, ...days });

    // The shopper can open and tick it, but gets no link into a book they may not be in. Nobody else sees it.
    const theirs = (await note(shopper, id)).body.data.note;
    expect(theirs).toMatchObject({ can_edit: true, source: null });
    expect((await note(stranger, id)).status).toBe(404);

    expect((await list(me, book, days.from, days.to)).body.data.note).toEqual({ id, changes: 0 });
  });

  it("brings the same note up to date, keeping ticks and what was typed by hand", async () => {
    const { me, book, pancakes } = await setup();
    const id = (await send(me, book)).body.data.note_id as string;
    const before = (await note(me, id)).body.data.note.checklist as Array<{ _id: string; text: string }>;

    // In the shop: eggs are ticked in the note, and wine is typed in.
    const edited = [...before.map((c) => ({ ...c, done: c.text === "2 eggs" })), { text: "wine", done: false }];
    const put = await request(t.app).put(`/api/xennote/notes/${id}`).set(as(me)).send({ checklist: edited });
    expect(put.status, JSON.stringify(put.body)).toBe(200);

    // Back home the plan changes: pancakes twice, and a soup.
    const soup = await recipe(me, book, "Soup", [{ name: "stock", quantity: "1", unit: "l" }]);
    await add(me, book, { date: "2026-07-07", item_id: pancakes });
    await add(me, book, { date: "2026-07-08", item_id: soup });
    expect((await list(me, book, days.from, days.to)).body.data.note).toEqual({ id, changes: 3 });

    const again = await send(me, book);
    expect(again.body.data).toEqual({ note_id: id, made: false });
    const after = (await note(me, id)).body.data.note.checklist;
    expect(after.map((c: any) => [c.text, c.done])).toEqual([
      ["4 eggs", true],
      ["4 cups flour", false],
      ["salt", false],
      ["wine", false],
      ["1 l stock", false],
    ]);
    expect((await notes(me)).body.data.notes).toHaveLength(1);
    expect((await list(me, book, days.from, days.to)).body.data.note).toEqual({ id, changes: 0 });
  });

  it("gives each person their own export, starts again when a note was deleted, and refuses an empty list", async () => {
    const { me, book, key, viewer } = await setup();
    const first = (await send(me, book)).body.data.note_id as string;
    const theirs = await send(viewer, book);
    expect(theirs.body.data.made).toBe(true);
    expect(theirs.body.data.note_id).not.toBe(first);
    expect((await list(me, book, days.from, days.to)).body.data.note.id).toBe(first);
    expect((await notes(viewer)).body.data.notes).toHaveLength(1);

    await request(t.app).delete(`/api/xennote/notes/${first}`).set(as(me));
    expect((await list(me, book, days.from, days.to)).body.data.note).toBeNull();
    for (const name of ["flour", "eggs", "salt"]) await tick(me, book, key(name));
    expect((await send(me, book)).status).toBe(400);
    await tick(me, book, key("salt"), false);
    const second = await send(me, book);
    expect(second.body.data.made).toBe(true);
    expect(second.body.data.note_id).not.toBe(first);
  });
});

describe("copying any number of days", () => {
  it("copies as many days as asked, from any day", async () => {
    const me = await createUser();
    const book = await bookOf(me);
    await add(me, book, { date: "2026-08-05", text: "First" });
    await add(me, book, { date: "2026-08-14", text: "Last" });
    await add(me, book, { date: "2026-08-15", text: "Too late" });
    const copy = (body: object) => api(me).post(`/books/${book}/plan/copy`, body);

    const res = await copy({ from: "2026-08-05", to: "2026-08-19", days: 10 });
    expect(res.body.data.copied).toBe(2);
    const later = (await plan(me, book, "2026-08-19", "2026-09-10")).body.data.entries;
    expect(later.map((e: any) => [e.date, e.title])).toEqual([
      ["2026-08-19", "First"],
      ["2026-08-28", "Last"],
    ]);
    expect((await copy({ from: "2026-08-05", to: "2026-08-19", days: 61 })).status).toBe(400);
    expect((await copy({ from: "2026-08-05", to: "2026-08-05", days: 3 })).status).toBe(400);
  });
});
