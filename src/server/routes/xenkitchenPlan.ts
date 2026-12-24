import express = require("express");
import { Types } from "mongoose";
import { XenKitchenBook, XenKitchenItem, XenKitchenPlan, XenKitchenShopping } from "../models/xenKitchen";
import { XenNote } from "../models/xenNote";
import { User } from "../models/user";
import { authenticateToken } from "../middleware/auth";
import {
  validate,
  validateParams,
  validateQuery,
  xenKitchenPlanBookParamSchema,
  xenKitchenPlanCopySchema,
  xenKitchenPlanCreateSchema,
  xenKitchenPlanEntryParamSchema,
  xenKitchenPlanRangeQuerySchema,
  xenKitchenPlanShoppingSchema,
  xenKitchenPlanUpdateSchema,
  xenKitchenShoppingExtraCreateSchema,
  xenKitchenShoppingExtraParamSchema,
  xenKitchenShoppingExtraUpdateSchema,
  xenKitchenShoppingHaveSchema,
  xenKitchenShoppingSendSchema,
} from "../utils/validation";
import { AppError, callerId } from "../utils/http";
import { canEdit, canView } from "../utils/xenKitchen";
import { SocketManager } from "../infrastructure/SocketManager";
import { notify } from "../utils/notificationUtils";
import { firstBlocked } from "../social/policy";
import {
  PLAN_SLOTS,
  SHOPPING_EXTRAS_LIMIT,
  buildShoppingList,
  extraLine,
  shoppingChanges,
  shoppingLineText,
  type ShoppingLine,
} from "../../shared/xenkitchen/shopping";
import { MAX_CHECKLIST_ITEMS, MAX_NOTEBOOK_PEOPLE } from "../../shared/xennote/notes";

// The meal plan (utils/validation/xenkitchenPlan.ts): recipes planned for days, per book. Everyone in the book sees it;
// editors change it; viewers can read it and make a shopping list. A non-member gets a 404, so ids can't be probed.
// A shopping list is for any run of days and is shared by the book too: anyone in it, viewers included, can tick what
// they got and add things. Exporting it to XenNote is each person's own (they choose who gets that note).

const MAX_PER_DAY = 12;
const MAX_PER_BOOK = 2000;
const DAY_MS = 86_400_000;
const shiftDay = (d: string, days: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

async function loadBook(uid: string, id: string, need: "view" | "edit") {
  const book = await XenKitchenBook.findById(id).lean();
  if (!book || !canView(book, uid)) throw new AppError(404, "Book not found");
  if (need === "edit" && !canEdit(book, uid)) throw new AppError(403, "You can view this book but not change it");
  return book;
}

const slotOrder = (slot: string | null | undefined) => {
  const at = PLAN_SLOTS.indexOf((slot || "") as (typeof PLAN_SLOTS)[number]);
  // Meals with a time come in the order of the day; those without come after them.
  return at <= 0 ? PLAN_SLOTS.length : at;
};

/**
 * Entries in a range, in the order of the day, each with its recipe (null for a meal that is only text). An entry whose
 * recipe is gone or has left the book is dropped and removed.
 */
async function planFor(bookId: string, from: string, to: string) {
  const entries = await XenKitchenPlan.find({ book_id: bookId, date: { $gte: from, $lte: to } })
    .sort({ date: 1, created_at: 1 })
    .lean();
  const items = await XenKitchenItem.find(
    { _id: { $in: entries.filter((e) => e.item_id).map((e) => e.item_id) }, book_id: bookId },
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

const serialize = ({ entry, item }: { entry: Planned["entry"]; item: PlannedItem | null }) => ({
  _id: String(entry._id),
  date: entry.date,
  item_id: item ? String(item._id) : null,
  title: item ? item.title || "Untitled" : entry.text || "Meal",
  slot: entry.slot || "",
  servings: entry.servings ?? null,
  recipe_servings: item?.servings ?? null,
});

/** The shopping list for the recipes planned in a range. Meals that are only text add nothing. */
async function shoppingFor(bookId: string, from: string, to: string) {
  const plan = (await planFor(bookId, from, to)).filter((p) => p.item);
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

const noteItems = (note: { checklist: Array<{ _id?: unknown; text: string; done: boolean }> }) =>
  note.checklist.map((c) => ({ _id: String(c._id), text: c.text, done: c.done }));

type SavedList = {
  have?: string[] | null;
  extras?: Array<{ _id?: unknown; text?: string | null; done?: boolean | null }> | null;
  exports?: Array<{ user_id?: string | null; note_id?: string | null; sent?: unknown }> | null;
} | null;
type Sent = Array<{ key: string; item_id: string; text: string }>;

const extrasOf = (saved: SavedList) =>
  (saved?.extras ?? []).map((e) => ({ _id: String(e._id), text: e.text ?? "", done: !!e.done }));

/** What is still to buy: the lines nobody ticked, then the hand-added things nobody ticked. */
const toBuy = (lines: ShoppingLine[], saved: SavedList) => [
  ...lines.filter((l) => !(saved?.have ?? []).includes(l.key)),
  ...extrasOf(saved)
    .filter((e) => !e.done)
    .map(extraLine),
];

/** Change a list's record, making it on first use. Two people starting the same list at once both land. */
async function saveList(bookId: string, from: string, to: string, update: Record<string, unknown>) {
  const run = () =>
    XenKitchenShopping.updateOne(
      { book_id: bookId, from, to },
      { ...update, $set: { ...((update.$set as object) ?? {}), updated_at: new Date() } },
      { upsert: true },
    );
  try {
    await run();
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e;
    await run();
  }
}

/** The note a list was sent to, if the caller still owns it and it isn't in the trash. */
async function sentNote(uid: string, noteId: string | null | undefined) {
  if (!noteId || !Types.ObjectId.isValid(noteId)) return null;
  const note = await XenNote.findById(noteId);
  return note && note.owner_id === uid && note.type === "checklist" ? note : null;
}

/** Everyone in the book plans together, so every change is pushed to them (and to the caller's other tabs). */
function planChanged(book: { _id: unknown; members: Array<{ user_id: string }> }) {
  SocketManager.getInstance().notifyXenKitchenBookUpdate(
    String(book._id),
    book.members.map((m) => m.user_id),
  );
}

module.exports = function (app: express.Application) {
  app.get(
    "/api/xenkitchen/books/:bookId/plan",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validateQuery(xenKitchenPlanRangeQuerySchema),
    async (req, res) => {
      const { from, to } = xenKitchenPlanRangeQuerySchema.parse(req.query);
      await loadBook(callerId(req), req.params.bookId as string, "view");
      const plan = await planFor(req.params.bookId as string, from, to);
      res.json({ status: true, data: { entries: plan.map(serialize) } });
    },
  );

  app.post(
    "/api/xenkitchen/books/:bookId/plan",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenPlanCreateSchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      const body = xenKitchenPlanCreateSchema.parse(req.body);
      const book = await loadBook(callerId(req), bookId, "edit");
      const item = body.item_id
        ? await XenKitchenItem.findOne({ _id: body.item_id, book_id: bookId }, "title servings").lean()
        : null;
      if (body.item_id && !item) throw new AppError(404, "That recipe isn't in this book");
      if ((await XenKitchenPlan.countDocuments({ book_id: bookId, date: body.date })) >= MAX_PER_DAY) {
        throw new AppError(400, `A day can have up to ${MAX_PER_DAY} meals`);
      }
      if ((await XenKitchenPlan.countDocuments({ book_id: bookId })) >= MAX_PER_BOOK) {
        throw new AppError(400, "This plan is full. Remove some old meals first.");
      }
      const entry = await XenKitchenPlan.create({
        book_id: bookId,
        date: body.date,
        item_id: body.item_id ?? null,
        text: body.item_id ? "" : body.text,
        slot: body.slot ?? "",
        servings: body.item_id ? (body.servings ?? null) : null,
        created_by: callerId(req),
      });
      planChanged(book);
      res.status(201).json({ status: true, data: { entry: serialize({ entry: entry.toObject(), item }) } });
    },
  );

  // Copy a run of days onto another: every meal moves by the same number of days. A meal already planned that day is
  // not doubled (so pressing it twice is harmless), and a full day or plan just stops taking more.
  app.post(
    "/api/xenkitchen/books/:bookId/plan/copy",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenPlanCopySchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      const { from, to, days } = xenKitchenPlanCopySchema.parse(req.body);
      const book = await loadBook(callerId(req), bookId, "edit");
      const offset = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
      const source = await planFor(bookId, from, shiftDay(from, days - 1));
      const target = await XenKitchenPlan.find({
        book_id: bookId,
        date: { $gte: to, $lte: shiftDay(to, days - 1) },
      }).lean();
      const perDay = new Map<string, number>();
      const taken = new Set<string>();
      for (const e of target) {
        perDay.set(e.date, (perDay.get(e.date) ?? 0) + 1);
        taken.add(`${e.date}|${e.item_id ?? e.text}`);
      }
      let room = MAX_PER_BOOK - (await XenKitchenPlan.countDocuments({ book_id: bookId }));
      const toCreate: Array<Record<string, unknown>> = [];
      for (const { entry } of source) {
        const date = shiftDay(entry.date, offset);
        const what = `${date}|${entry.item_id ?? entry.text}`;
        if (taken.has(what)) continue;
        if ((perDay.get(date) ?? 0) >= MAX_PER_DAY || room <= 0) continue;
        perDay.set(date, (perDay.get(date) ?? 0) + 1);
        taken.add(what);
        room--;
        toCreate.push({
          book_id: bookId,
          date,
          item_id: entry.item_id ?? null,
          text: entry.text ?? "",
          slot: entry.slot ?? "",
          servings: entry.servings ?? null,
          created_by: callerId(req),
        });
      }
      if (toCreate.length > 0) {
        await XenKitchenPlan.insertMany(toCreate);
        planChanged(book);
      }
      res.json({ status: true, data: { copied: toCreate.length, skipped: source.length - toCreate.length } });
    },
  );

  async function loadEntry(req: express.Request, need: "view" | "edit") {
    const entry = await XenKitchenPlan.findById(req.params.entryId);
    if (!entry) throw new AppError(404, "Not found");
    const book = await loadBook(callerId(req), String(entry.book_id), need);
    return { entry, book };
  }

  app.put(
    "/api/xenkitchen/plan/:entryId",
    authenticateToken,
    validateParams(xenKitchenPlanEntryParamSchema),
    validate(xenKitchenPlanUpdateSchema),
    async (req, res) => {
      const body = xenKitchenPlanUpdateSchema.parse(req.body);
      const { entry, book } = await loadEntry(req, "edit");
      if (body.date !== undefined) entry.date = body.date;
      if (body.servings !== undefined && entry.item_id) entry.servings = body.servings;
      if (body.slot !== undefined) entry.slot = body.slot;
      await entry.save();
      const item = entry.item_id
        ? await XenKitchenItem.findOne({ _id: entry.item_id, book_id: entry.book_id }, "title servings").lean()
        : null;
      if (entry.item_id && !item) throw new AppError(404, "That recipe is gone");
      planChanged(book);
      res.json({ status: true, data: { entry: serialize({ entry: entry.toObject(), item }) } });
    },
  );

  app.delete(
    "/api/xenkitchen/plan/:entryId",
    authenticateToken,
    validateParams(xenKitchenPlanEntryParamSchema),
    async (req, res) => {
      const { entry, book } = await loadEntry(req, "edit");
      await entry.deleteOne();
      planChanged(book);
      res.json({ status: true, message: "Removed" });
    },
  );

  // The shopping list for the meals planned in a range, made when asked for. With it: what has been ticked and added
  // by anyone in the book, and the note the caller exported it to (with how many changes exporting again would make).
  app.post(
    "/api/xenkitchen/books/:bookId/plan/shopping-list",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenPlanShoppingSchema),
    async (req, res) => {
      const uid = callerId(req);
      const bookId = req.params.bookId as string;
      const { from, to } = xenKitchenPlanShoppingSchema.parse(req.body);
      await loadBook(uid, bookId, "view");
      const { meals, lines } = await shoppingFor(bookId, from, to);
      const saved = await XenKitchenShopping.findOne({ book_id: bookId, from, to }).lean();
      const have = (saved?.have ?? []).filter((key) => lines.some((l) => l.key === key));
      const mine = saved?.exports?.find((e) => e.user_id === uid);
      const note = await sentNote(uid, mine?.note_id);
      const changes = note
        ? shoppingChanges(toBuy(lines, saved), (mine?.sent ?? []) as Sent, noteItems(note)).count
        : 0;
      res.json({
        status: true,
        data: {
          from,
          to,
          meals,
          lines,
          have,
          extras: extrasOf(saved),
          note: note ? { id: note.id as string, changes } : null,
        },
      });
    },
  );

  // The lists the book has going, newest first, so someone shopping can get back to the one already started.
  app.get(
    "/api/xenkitchen/books/:bookId/plan/shopping-lists",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      await loadBook(callerId(req), bookId, "view");
      const saved = await XenKitchenShopping.find({ book_id: bookId }).sort({ updated_at: -1 }).limit(6).lean();
      const lists = await Promise.all(
        saved.map(async (list) => {
          const { lines } = await shoppingFor(bookId, list.from, list.to);
          const extras = extrasOf(list);
          return {
            from: list.from,
            to: list.to,
            total: lines.length + extras.length,
            got: lines.filter((l) => list.have.includes(l.key)).length + extras.filter((e) => e.done).length,
          };
        }),
      );
      res.json({ status: true, data: { lists: lists.filter((l) => l.total > 0) } });
    },
  );

  // Tick a line as got, or untick it. One line at a time, so two people ticking at once both count.
  app.put(
    "/api/xenkitchen/books/:bookId/plan/shopping-list/have",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenShoppingHaveSchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      const { from, to, key, have } = xenKitchenShoppingHaveSchema.parse(req.body);
      const book = await loadBook(callerId(req), bookId, "view");
      await saveList(bookId, from, to, have ? { $addToSet: { have: key } } : { $pull: { have: key } });
      planChanged(book);
      res.json({ status: true, message: "Saved" });
    },
  );

  // Things to buy that no recipe asks for.
  app.post(
    "/api/xenkitchen/books/:bookId/plan/shopping-list/extras",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenShoppingExtraCreateSchema),
    async (req, res) => {
      const uid = callerId(req);
      const bookId = req.params.bookId as string;
      const { from, to, text } = xenKitchenShoppingExtraCreateSchema.parse(req.body);
      const book = await loadBook(uid, bookId, "view");
      const saved = await XenKitchenShopping.findOne({ book_id: bookId, from, to }, "extras").lean();
      if ((saved?.extras.length ?? 0) >= SHOPPING_EXTRAS_LIMIT) {
        throw new AppError(400, `A list can have up to ${SHOPPING_EXTRAS_LIMIT} added items`);
      }
      const _id = new Types.ObjectId();
      await saveList(bookId, from, to, { $push: { extras: { _id, text, done: false, added_by: uid } } });
      planChanged(book);
      res.status(201).json({ status: true, data: { extra: { _id: String(_id), text, done: false } } });
    },
  );

  app.put(
    "/api/xenkitchen/books/:bookId/plan/shopping-list/extras/:extraId",
    authenticateToken,
    validateParams(xenKitchenShoppingExtraParamSchema),
    validate(xenKitchenShoppingExtraUpdateSchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      const body = xenKitchenShoppingExtraUpdateSchema.parse(req.body);
      const book = await loadBook(callerId(req), bookId, "view");
      const set: Record<string, unknown> = { updated_at: new Date() };
      if (body.text !== undefined) set["extras.$.text"] = body.text;
      if (body.done !== undefined) set["extras.$.done"] = body.done;
      const done = await XenKitchenShopping.updateOne(
        { book_id: bookId, "extras._id": req.params.extraId as string },
        { $set: set },
      );
      if (done.matchedCount === 0) throw new AppError(404, "Not found");
      planChanged(book);
      res.json({ status: true, message: "Saved" });
    },
  );

  app.delete(
    "/api/xenkitchen/books/:bookId/plan/shopping-list/extras/:extraId",
    authenticateToken,
    validateParams(xenKitchenShoppingExtraParamSchema),
    async (req, res) => {
      const bookId = req.params.bookId as string;
      const book = await loadBook(callerId(req), bookId, "view");
      await XenKitchenShopping.updateOne(
        { book_id: bookId, "extras._id": req.params.extraId as string },
        { $pull: { extras: { _id: req.params.extraId as string } }, $set: { updated_at: new Date() } },
      );
      planChanged(book);
      res.json({ status: true, message: "Removed" });
    },
  );

  // Export what is left to buy to XenNote as a checklist shared with the people chosen (for someone outside the book).
  // The first time makes the note; after that the caller's same note is brought up to date (shoppingChanges), so there
  // is one note per list however often this is pressed.
  app.post(
    "/api/xenkitchen/books/:bookId/plan/shopping-list/send",
    authenticateToken,
    validateParams(xenKitchenPlanBookParamSchema),
    validate(xenKitchenShoppingSendSchema),
    async (req, res) => {
      const uid = callerId(req);
      const bookId = req.params.bookId as string;
      const body = xenKitchenShoppingSendSchema.parse(req.body);
      const { from, to } = body;
      await loadBook(uid, bookId, "view");
      const saved = await XenKitchenShopping.findOne({ book_id: bookId, from, to }).lean();
      const lines = toBuy((await shoppingFor(bookId, from, to)).lines, saved);

      const share = [...new Set(body.share)].filter((id) => id !== uid);
      if ((await firstBlocked(uid, share)) !== null) throw new AppError(403, "You can't add that person");
      const people = (await User.find({ _id: { $in: share } }, "_id").lean()).map((u) => String(u._id));

      const mine = saved?.exports?.find((e) => e.user_id === uid);
      let note = await sentNote(uid, mine?.note_id);
      const previous = note ? ((mine?.sent ?? []) as Sent) : [];
      if (!note && lines.length === 0) throw new AppError(400, "There is nothing left to buy on this list");

      const made = !note;
      const item = (line: ShoppingLine) => ({ _id: new Types.ObjectId(), text: shoppingLineText(line), done: false });
      let sent: Sent;
      if (!note) {
        const items = lines.slice(0, MAX_CHECKLIST_ITEMS).map((line) => ({ line, item: item(line) }));
        note = new XenNote({
          owner_id: uid,
          updated_by: uid,
          type: "checklist",
          title: body.title,
          labels: ["Shopping"],
          checklist: items.map((i) => i.item),
          source: { app: "xenkitchen", book_id: bookId, from, to },
        });
        sent = items.map((i) => ({ key: i.line.key, item_id: String(i.item._id), text: i.item.text }));
      } else {
        const changes = shoppingChanges(lines, previous, noteItems(note));
        const gone = new Set(changes.remove.map((r) => r.item_id));
        const rewritten = new Map(changes.rewrite.map((r) => [r.item_id, r.line]));
        const kept = note.checklist
          .filter((c) => !gone.has(String(c._id)))
          .map((c) => {
            const line = rewritten.get(String(c._id));
            return { _id: c._id, text: line ? shoppingLineText(line) : c.text, done: c.done };
          });
        const added = changes.add
          .slice(0, Math.max(0, MAX_CHECKLIST_ITEMS - kept.length))
          .map((line) => ({ line, item: item(line) }));
        note.set("checklist", [...kept, ...added.map((a) => a.item)]);
        note.updated_by = uid;
        sent = [
          ...previous
            .filter((p) => !gone.has(p.item_id))
            .map((p) => {
              const line = rewritten.get(p.item_id);
              return line ? { ...p, text: shoppingLineText(line) } : p;
            }),
          ...added.map((a) => ({ key: a.line.key, item_id: String(a.item._id), text: a.item.text })),
        ];
      }

      const already = new Set(note.members.map((m) => m.user_id));
      const added = people.filter((id) => !already.has(id));
      if (note.members.length + added.length > MAX_NOTEBOOK_PEOPLE) {
        throw new AppError(400, `${MAX_NOTEBOOK_PEOPLE} people per note is the limit`);
      }
      for (const id of added) note.members.push({ user_id: id, role: "editor", added_at: new Date() });
      await note.save();

      // Each person's export is their own entry: out with the old one, in with this.
      await saveList(bookId, from, to, { $pull: { exports: { user_id: uid } } });
      await saveList(bookId, from, to, { $push: { exports: { user_id: uid, note_id: note.id, sent } } });

      const me = (req.user as { username?: string }).username ?? "Someone";
      await Promise.all(
        added.map((id) =>
          notify(id, {
            app: "xennote",
            title: "A shopping list was shared with you",
            message: `${me} shared "${note.title}" with you.`,
            link: `/internal/xennote?note=${note.id}`,
            icon: "shopping_cart",
          }),
        ),
      );
      SocketManager.getInstance().notifyXenNoteUpdate([uid, ...note.members.map((m) => m.user_id)]);
      res.json({ status: true, message: made ? "Sent to XenNote" : "Note updated", data: { note_id: note.id, made } });
    },
  );
};
