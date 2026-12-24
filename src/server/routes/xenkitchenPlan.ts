import express = require("express");
import { Types } from "mongoose";
import { XenKitchenBook, XenKitchenItem, XenKitchenMealPlan, XenKitchenPlan } from "../models/xenKitchen";
import { XenNote } from "../models/xenNote";
import { User } from "../models/user";
import { authenticateToken } from "../middleware/auth";
import {
  validate,
  validateParams,
  validateQuery,
  xenKitchenMealPlanParamSchema,
  xenKitchenMealPlanPeopleSchema,
  xenKitchenMealPlanPersonParamSchema,
  xenKitchenMealPlanSchema,
  xenKitchenPlanCopySchema,
  xenKitchenPlanCreateSchema,
  xenKitchenPlanEntryParamSchema,
  xenKitchenPlanRangeQuerySchema,
  xenKitchenPlanUpdateSchema,
  xenKitchenShoppingDaysSchema,
  xenKitchenShoppingExtraCreateSchema,
  xenKitchenShoppingExtraParamSchema,
  xenKitchenShoppingExtraUpdateSchema,
  xenKitchenShoppingHaveSchema,
  xenKitchenShoppingSchema,
  xenKitchenShoppingSendSchema,
} from "../utils/validation";
import { AppError, callerId } from "../utils/http";
import { canView } from "../utils/xenKitchen";
import { PUBLIC_USER_FIELDS, cosmeticsOf } from "../utils/publicUser";
import { SocketManager } from "../infrastructure/SocketManager";
import { notify } from "../utils/notificationUtils";
import { addRefused, firstBlocked } from "../social/policy";
import {
  MEAL_PLAN_PEOPLE_MAX,
  PLAN_SLOTS,
  SHOPPING_EXTRAS_LIMIT,
  buildShoppingList,
  extraLine,
  shoppingChanges,
  shoppingLineText,
  type ShoppingLine,
} from "../../shared/xenkitchen/shopping";
import { MAX_CHECKLIST_ITEMS, MAX_NOTEBOOK_PEOPLE } from "../../shared/xennote/notes";

// Meal plans (utils/validation/xenkitchenPlan.ts). A plan is a named calendar of meals with its own people, separate
// from recipe books. Everyone on a plan can plan meals, add or remove people, and use its shopping list; the one thing
// kept for its owner is renaming it. Someone not on it gets a 404, so ids can't be probed. A meal's recipe can come from any book the
// person adding it can open; everyone on the plan can then read that recipe while it is planned (routes/xenkitchen.ts).

const MAX_PER_DAY = 12;
const MAX_PER_PLAN = 2000;
const MAX_PLANS = 20;
const DAY_MS = 86_400_000;
const shiftDay = (d: string, days: number) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const onPlan = (plan: { members: Array<{ user_id: string }> } | null, uid: string) =>
  !!plan?.members.some((m) => m.user_id === uid);

async function loadPlan(uid: string, id: string) {
  const plan = await XenKitchenMealPlan.findById(id);
  if (!plan || !onPlan(plan, uid)) throw new AppError(404, "Meal plan not found");
  return plan;
}
type PlanDoc = Awaited<ReturnType<typeof loadPlan>>;

/** The caller's plans, oldest first. Everyone has at least one, so the planner always has somewhere to plan. */
async function myPlans(uid: string) {
  const find = () => XenKitchenMealPlan.find({ "members.user_id": uid }).sort({ created_at: 1 });
  const plans = await find();
  if (plans.length > 0) return plans;
  await XenKitchenMealPlan.create({ name: "My meal plan", owner_id: uid, members: [{ user_id: uid }] });
  return find();
}

async function serializePlans(plans: PlanDoc[]) {
  const ids = [...new Set(plans.flatMap((p) => p.members.map((m) => m.user_id)))];
  const users = ids.length ? await User.find({ _id: { $in: ids } }, PUBLIC_USER_FIELDS).lean() : [];
  const people = new Map(users.map((u) => [String(u._id), u]));
  return plans.map((plan) => ({
    _id: plan.id as string,
    name: plan.name,
    owner_id: plan.owner_id,
    members: plan.members.map((m) => ({
      user_id: m.user_id,
      username: (people.get(m.user_id) as { username?: string } | undefined)?.username ?? "Unknown",
      avatar: (people.get(m.user_id) as { avatar?: string | null } | undefined)?.avatar ?? null,
      cosmetics: cosmeticsOf(people.get(m.user_id)),
    })),
  }));
}

const slotOrder = (slot: string | null | undefined) => {
  const at = PLAN_SLOTS.indexOf((slot || "") as (typeof PLAN_SLOTS)[number]);
  // Meals with a time come in the order of the day; those without come after them.
  return at <= 0 ? PLAN_SLOTS.length : at;
};

/**
 * Entries in a range, in the order of the day, each with its recipe (null for a meal that is only text). An entry whose
 * recipe is gone is dropped and removed.
 */
async function planFor(planId: string, from: string, to: string) {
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
async function shoppingFor(planId: string, from: string, to: string) {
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

type Sent = Array<{ key: string; item_id: string; text: string }>;

const extrasOf = (plan: PlanDoc) =>
  (plan.shopping?.extras ?? []).map((e) => ({ _id: String(e._id), text: e.text ?? "", done: !!e.done }));

/** What is still to buy: the lines nobody ticked, then the hand-added things nobody ticked. */
const toBuy = (lines: ShoppingLine[], plan: PlanDoc) => [
  ...lines.filter((l) => !(plan.shopping?.have ?? []).includes(l.key)),
  ...extrasOf(plan)
    .filter((e) => !e.done)
    .map(extraLine),
];

/** The days the plan's list is for: the ones chosen, or a week from the caller's today when none were yet. */
const shoppingDays = (plan: PlanDoc, today: string) =>
  plan.shopping?.from && plan.shopping.to
    ? { from: plan.shopping.from, to: plan.shopping.to, chosen: true }
    : { from: today, to: shiftDay(today, 6), chosen: false };

const noteItems = (note: { checklist: Array<{ _id?: unknown; text: string; done: boolean }> }) =>
  note.checklist.map((c) => ({ _id: String(c._id), text: c.text, done: c.done }));

/** The note a list was exported to, if the caller still owns it and it isn't in the trash. */
async function sentNote(uid: string, noteId: string | null | undefined) {
  if (!noteId || !Types.ObjectId.isValid(noteId)) return null;
  const note = await XenNote.findById(noteId);
  return note && note.owner_id === uid && note.type === "checklist" ? note : null;
}

/** Everyone on a plan uses it together, so every change is pushed to them (and to the caller's other tabs). */
function planChanged(plan: { _id: unknown; members: Array<{ user_id: string }> }, also: string[] = []) {
  SocketManager.getInstance().notifyXenKitchenBookUpdate(String(plan._id), [
    ...plan.members.map((m) => m.user_id),
    ...also,
  ]);
}

const touch = (id: unknown, update: Record<string, unknown>) =>
  XenKitchenMealPlan.updateOne(
    { _id: id },
    { ...update, $set: { ...((update.$set as object) ?? {}), updated_at: new Date() } },
  );

module.exports = function (app: express.Application) {
  // ---------- plans and their people ----------
  app.get("/api/xenkitchen/plans", authenticateToken, async (req, res) => {
    res.json({ status: true, data: { plans: await serializePlans(await myPlans(callerId(req))) } });
  });

  app.post("/api/xenkitchen/plans", authenticateToken, validate(xenKitchenMealPlanSchema), async (req, res) => {
    const uid = callerId(req);
    const { name } = xenKitchenMealPlanSchema.parse(req.body);
    if ((await XenKitchenMealPlan.countDocuments({ "members.user_id": uid })) >= MAX_PLANS) {
      throw new AppError(400, `You can be on up to ${MAX_PLANS} meal plans`);
    }
    const plan = await XenKitchenMealPlan.create({ name, owner_id: uid, members: [{ user_id: uid }] });
    planChanged(plan);
    res.status(201).json({ status: true, data: { plan: (await serializePlans([plan]))[0] } });
  });

  app.put(
    "/api/xenkitchen/plans/:planId",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenMealPlanSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      if (plan.owner_id !== callerId(req)) throw new AppError(403, "Only the plan's owner can rename it");
      plan.name = xenKitchenMealPlanSchema.parse(req.body).name;
      plan.updated_at = new Date();
      await plan.save();
      planChanged(plan);
      res.json({ status: true, data: { plan: (await serializePlans([plan]))[0] } });
    },
  );

  app.post(
    "/api/xenkitchen/plans/:planId/people",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenMealPlanPeopleSchema),
    async (req, res) => {
      const uid = callerId(req);
      const plan = await loadPlan(uid, req.params.planId as string);
      const { userIds } = xenKitchenMealPlanPeopleSchema.parse(req.body);
      if (await addRefused(res, uid, userIds)) return;
      const found = (await User.find({ _id: { $in: userIds } }, "_id").lean()).map((u) => String(u._id));
      const added = found.filter((id) => !onPlan(plan, id));
      if (plan.members.length + added.length > MEAL_PLAN_PEOPLE_MAX) {
        throw new AppError(400, `${MEAL_PLAN_PEOPLE_MAX} people per meal plan is the limit`);
      }
      for (const id of added) plan.members.push({ user_id: id, added_at: new Date() });
      plan.updated_at = new Date();
      await plan.save();
      planChanged(plan);
      const me = (req.user as { username?: string }).username ?? "Someone";
      await Promise.all(
        added.map((id) =>
          notify(id, {
            app: "xenkitchen",
            title: "You were added to a meal plan",
            message: `${me} added you to the meal plan "${plan.name}".`,
            link: `/internal/xenkitchen/plan?plan=${plan.id}`,
          }).catch(() => {}),
        ),
      );
      res.json({ status: true, data: { plan: (await serializePlans([plan]))[0] } });
    },
  );

  // Anyone on a plan can take someone off it, themselves included. The last person leaving ends the plan.
  app.delete(
    "/api/xenkitchen/plans/:planId/people/:userId",
    authenticateToken,
    validateParams(xenKitchenMealPlanPersonParamSchema),
    async (req, res) => {
      const uid = callerId(req);
      const plan = await loadPlan(uid, req.params.planId as string);
      const target = req.params.userId as string;
      if (!onPlan(plan, target)) throw new AppError(404, "They are not on this plan");
      plan.set(
        "members",
        plan.members.filter((m) => m.user_id !== target),
      );
      if (plan.members.length === 0) {
        await XenKitchenPlan.deleteMany({ plan_id: plan._id });
        await plan.deleteOne();
      } else {
        // The owner leaving hands the plan to whoever has been on it longest.
        if (plan.owner_id === target) plan.owner_id = plan.members[0].user_id;
        plan.updated_at = new Date();
        await plan.save();
      }
      planChanged(plan, [target]);
      res.json({ status: true, message: target === uid ? "You left the plan" : "Removed" });
    },
  );

  // ---------- meals ----------
  app.get(
    "/api/xenkitchen/plans/:planId/meals",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validateQuery(xenKitchenPlanRangeQuerySchema),
    async (req, res) => {
      const { from, to } = xenKitchenPlanRangeQuerySchema.parse(req.query);
      await loadPlan(callerId(req), req.params.planId as string);
      const plan = await planFor(req.params.planId as string, from, to);
      res.json({ status: true, data: { entries: plan.map(serialize) } });
    },
  );

  app.post(
    "/api/xenkitchen/plans/:planId/meals",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenPlanCreateSchema),
    async (req, res) => {
      const uid = callerId(req);
      const planId = req.params.planId as string;
      const body = xenKitchenPlanCreateSchema.parse(req.body);
      const plan = await loadPlan(uid, planId);
      // A recipe goes on from a book the person adding it can open.
      const item = body.item_id ? await XenKitchenItem.findById(body.item_id, "title servings book_id").lean() : null;
      const book = item ? await XenKitchenBook.findById(item.book_id, "members").lean() : null;
      if (body.item_id && (!item || !canView(book as never, uid))) throw new AppError(404, "Recipe not found");
      if ((await XenKitchenPlan.countDocuments({ plan_id: planId, date: body.date })) >= MAX_PER_DAY) {
        throw new AppError(400, `A day can have up to ${MAX_PER_DAY} meals`);
      }
      if ((await XenKitchenPlan.countDocuments({ plan_id: planId })) >= MAX_PER_PLAN) {
        throw new AppError(400, "This plan is full. Remove some old meals first.");
      }
      const entry = await XenKitchenPlan.create({
        plan_id: planId,
        date: body.date,
        item_id: body.item_id ?? null,
        text: body.item_id ? "" : body.text,
        slot: body.slot ?? "",
        servings: body.item_id ? (body.servings ?? null) : null,
        created_by: uid,
      });
      planChanged(plan);
      res.status(201).json({ status: true, data: { entry: serialize({ entry: entry.toObject(), item }) } });
    },
  );

  // Copy a run of days onto another: every meal moves by the same number of days. A meal already planned that day is
  // not doubled (so pressing it twice is harmless), and a full day or plan just stops taking more.
  app.post(
    "/api/xenkitchen/plans/:planId/copy",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenPlanCopySchema),
    async (req, res) => {
      const planId = req.params.planId as string;
      const { from, to, days } = xenKitchenPlanCopySchema.parse(req.body);
      const plan = await loadPlan(callerId(req), planId);
      const offset = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
      const source = await planFor(planId, from, shiftDay(from, days - 1));
      const target = await XenKitchenPlan.find({
        plan_id: planId,
        date: { $gte: to, $lte: shiftDay(to, days - 1) },
      }).lean();
      const perDay = new Map<string, number>();
      const taken = new Set<string>();
      for (const e of target) {
        perDay.set(e.date, (perDay.get(e.date) ?? 0) + 1);
        taken.add(`${e.date}|${e.item_id ?? e.text}`);
      }
      let room = MAX_PER_PLAN - (await XenKitchenPlan.countDocuments({ plan_id: planId }));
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
          plan_id: planId,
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
        planChanged(plan);
      }
      res.json({ status: true, data: { copied: toCreate.length, skipped: source.length - toCreate.length } });
    },
  );

  async function loadEntry(req: express.Request) {
    const entry = await XenKitchenPlan.findById(req.params.entryId);
    if (!entry || !entry.plan_id) throw new AppError(404, "Not found");
    const plan = await loadPlan(callerId(req), String(entry.plan_id));
    return { entry, plan };
  }

  app.put(
    "/api/xenkitchen/plan/:entryId",
    authenticateToken,
    validateParams(xenKitchenPlanEntryParamSchema),
    validate(xenKitchenPlanUpdateSchema),
    async (req, res) => {
      const body = xenKitchenPlanUpdateSchema.parse(req.body);
      const { entry, plan } = await loadEntry(req);
      if (body.date !== undefined) entry.date = body.date;
      if (body.servings !== undefined && entry.item_id) entry.servings = body.servings;
      if (body.slot !== undefined) entry.slot = body.slot;
      await entry.save();
      const item = entry.item_id ? await XenKitchenItem.findById(entry.item_id, "title servings").lean() : null;
      if (entry.item_id && !item) throw new AppError(404, "That recipe is gone");
      planChanged(plan);
      res.json({ status: true, data: { entry: serialize({ entry: entry.toObject(), item }) } });
    },
  );

  app.delete(
    "/api/xenkitchen/plan/:entryId",
    authenticateToken,
    validateParams(xenKitchenPlanEntryParamSchema),
    async (req, res) => {
      const { entry, plan } = await loadEntry(req);
      await entry.deleteOne();
      planChanged(plan);
      res.json({ status: true, message: "Removed" });
    },
  );

  // ---------- the plan's shopping list ----------
  // What the recipes planned in the days being shopped for need, made when asked for. With it: what anyone on the plan
  // ticked or added, and the note the caller exported it to (with how many changes exporting again would make).
  app.post(
    "/api/xenkitchen/plans/:planId/shopping",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingSchema),
    async (req, res) => {
      const uid = callerId(req);
      const { today } = xenKitchenShoppingSchema.parse(req.body);
      const plan = await loadPlan(uid, req.params.planId as string);
      const { from, to, chosen } = shoppingDays(plan, today);
      const { meals, lines } = await shoppingFor(plan.id, from, to);
      const have = (plan.shopping?.have ?? []).filter((key) => lines.some((l) => l.key === key));
      const mine = plan.shopping?.exports?.find((e) => e.user_id === uid);
      const note = await sentNote(uid, mine?.note_id);
      const changes = note ? shoppingChanges(toBuy(lines, plan), (mine?.sent ?? []) as Sent, noteItems(note)).count : 0;
      res.json({
        status: true,
        data: {
          from,
          to,
          // The days chosen are over: time to start a new list.
          passed: chosen && to < today,
          meals,
          lines,
          have,
          extras: extrasOf(plan),
          note: note ? { id: note.id as string, changes } : null,
        },
      });
    },
  );

  // Choose the days to shop for. With `fresh`, it is a new shop: ticks are cleared and bought extras dropped.
  app.put(
    "/api/xenkitchen/plans/:planId/shopping/days",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingDaysSchema),
    async (req, res) => {
      const { from, to } = xenKitchenShoppingDaysSchema.parse(req.body);
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      const fresh = req.query.fresh === "1";
      await touch(plan._id, {
        $set: { "shopping.from": from, "shopping.to": to, ...(fresh ? { "shopping.have": [] } : {}) },
        ...(fresh ? { $pull: { "shopping.extras": { done: true } } } : {}),
      });
      planChanged(plan);
      res.json({ status: true, message: "Saved" });
    },
  );

  // Tick a line as got, or untick it. One line at a time, so two people ticking at once both count.
  app.put(
    "/api/xenkitchen/plans/:planId/shopping/have",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingHaveSchema),
    async (req, res) => {
      const { key, have } = xenKitchenShoppingHaveSchema.parse(req.body);
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      await touch(plan._id, have ? { $addToSet: { "shopping.have": key } } : { $pull: { "shopping.have": key } });
      planChanged(plan);
      res.json({ status: true, message: "Saved" });
    },
  );

  // Things to buy that no recipe asks for.
  app.post(
    "/api/xenkitchen/plans/:planId/shopping/extras",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingExtraCreateSchema),
    async (req, res) => {
      const uid = callerId(req);
      const { text } = xenKitchenShoppingExtraCreateSchema.parse(req.body);
      const plan = await loadPlan(uid, req.params.planId as string);
      if ((plan.shopping?.extras.length ?? 0) >= SHOPPING_EXTRAS_LIMIT) {
        throw new AppError(400, `A list can have up to ${SHOPPING_EXTRAS_LIMIT} added items`);
      }
      const _id = new Types.ObjectId();
      await touch(plan._id, { $push: { "shopping.extras": { _id, text, done: false, added_by: uid } } });
      planChanged(plan);
      res.status(201).json({ status: true, data: { extra: { _id: String(_id), text, done: false } } });
    },
  );

  app.put(
    "/api/xenkitchen/plans/:planId/shopping/extras/:extraId",
    authenticateToken,
    validateParams(xenKitchenShoppingExtraParamSchema),
    validate(xenKitchenShoppingExtraUpdateSchema),
    async (req, res) => {
      const body = xenKitchenShoppingExtraUpdateSchema.parse(req.body);
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      const set: Record<string, unknown> = { updated_at: new Date() };
      if (body.text !== undefined) set["shopping.extras.$.text"] = body.text;
      if (body.done !== undefined) set["shopping.extras.$.done"] = body.done;
      const done = await XenKitchenMealPlan.updateOne(
        { _id: plan._id, "shopping.extras._id": req.params.extraId as string },
        { $set: set },
      );
      if (done.matchedCount === 0) throw new AppError(404, "Not found");
      planChanged(plan);
      res.json({ status: true, message: "Saved" });
    },
  );

  app.delete(
    "/api/xenkitchen/plans/:planId/shopping/extras/:extraId",
    authenticateToken,
    validateParams(xenKitchenShoppingExtraParamSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      await touch(plan._id, { $pull: { "shopping.extras": { _id: req.params.extraId as string } } });
      planChanged(plan);
      res.json({ status: true, message: "Removed" });
    },
  );

  // Export what is left to buy to XenNote as a checklist shared with the people chosen (for someone not on the plan).
  // The first time makes the note; after that the caller's same note is brought up to date (shoppingChanges).
  app.post(
    "/api/xenkitchen/plans/:planId/shopping/send",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingSendSchema.and(xenKitchenShoppingSchema)),
    async (req, res) => {
      const uid = callerId(req);
      const body = xenKitchenShoppingSendSchema.and(xenKitchenShoppingSchema).parse(req.body);
      const plan = await loadPlan(uid, req.params.planId as string);
      const planId = plan.id as string;
      const { from, to } = shoppingDays(plan, body.today);
      const lines = toBuy((await shoppingFor(planId, from, to)).lines, plan);

      const share = [...new Set(body.share)].filter((id) => id !== uid);
      if ((await firstBlocked(uid, share)) !== null) throw new AppError(403, "You can't add that person");
      const people = (await User.find({ _id: { $in: share } }, "_id").lean()).map((u) => String(u._id));

      const mine = plan.shopping?.exports?.find((e) => e.user_id === uid);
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
          source: { app: "xenkitchen", plan_id: planId, from, to },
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
      await touch(plan._id, { $pull: { "shopping.exports": { user_id: uid } } });
      await touch(plan._id, { $push: { "shopping.exports": { user_id: uid, note_id: note.id, sent } } });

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
