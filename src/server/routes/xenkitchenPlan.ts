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
  xenKitchenPlanOverviewQuerySchema,
  xenKitchenPlanRangeQuerySchema,
  xenKitchenPlanUpdateSchema,
  xenKitchenShoppingExportSchema,
  xenKitchenShoppingExtraCreateSchema,
  xenKitchenShoppingExtraParamSchema,
  xenKitchenShoppingExtraUpdateSchema,
  xenKitchenShoppingHaveSchema,
  xenKitchenShoppingMealsSchema,
} from "../utils/validation";
import { AppError, callerId } from "../utils/http";
import {
  extrasOf,
  listOpen,
  planFor,
  plansOverview,
  serialize,
  serializeMeals,
  shiftDay,
  shoppingFor,
  toBuy,
} from "../utils/xenKitchenPlans";
import { canView } from "../utils/xenKitchen";
import { PUBLIC_USER_FIELDS, cosmeticsOf } from "../utils/publicUser";
import { SocketManager } from "../infrastructure/SocketManager";
import { notify } from "../utils/notificationUtils";
import { addRefused } from "../social/policy";
import { MEAL_PLAN_PEOPLE_MAX, SHOPPING_EXTRAS_LIMIT, shoppingLineText } from "../../shared/xenkitchen/shopping";
import { MAX_CHECKLIST_ITEMS } from "../../shared/xennote/notes";

// Meal plans (utils/validation/xenkitchenPlan.ts). A plan is a named calendar of meals with its own people, separate
// from recipe books. Everyone on a plan can plan meals, add or remove people, and use its shopping list; the one thing
// kept for its owner is renaming it. Someone not on it gets a 404, so ids can't be probed. A meal's recipe can come from any book the
// person adding it can open; everyone on the plan can then read that recipe while it is planned (routes/xenkitchen.ts).

const MAX_PER_DAY = 12;
const MAX_PER_PLAN = 2000;
const MAX_PLANS = 20;
const DAY_MS = 86_400_000;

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

const EMPTY_LIST = { started_at: null, meal_ids: [], have: [], extras: [] };

/** Change the open list. Someone else on the plan may have just finished it: then nothing changes and the caller is told. */
async function touchList(id: unknown, update: Record<string, unknown>) {
  const done = await XenKitchenMealPlan.updateOne(
    { _id: id, "shopping.started_at": { $ne: null } },
    { ...update, $set: { ...((update.$set as object) ?? {}), updated_at: new Date() } },
  );
  if (done.matchedCount === 0) throw new AppError(409, "This shopping list is already finished");
}

module.exports = function (app: express.Application) {
  // Every plan I am on with today's meals, what is next, and its shopping list, for the XenKitchen page.
  app.get(
    "/api/xenkitchen/plans/overview",
    authenticateToken,
    validateQuery(xenKitchenPlanOverviewQuerySchema),
    async (req, res) => {
      const { today } = xenKitchenPlanOverviewQuerySchema.parse(req.query);
      const uid = callerId(req);
      await myPlans(uid);
      res.json({ status: true, data: { plans: await plansOverview(uid, today) } });
    },
  );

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
      res.json({ status: true, data: { entries: await serializeMeals(plan) } });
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
      if (body.bought !== undefined && entry.item_id) entry.bought_at = body.bought ? new Date() : null;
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
  // A list is made for the planned meals someone picks, and stays open for everyone on the plan until it is finished or
  // discarded. What it needs is worked out when it is read, so a change to a recipe or its servings shows on it.
  app.get(
    "/api/xenkitchen/plans/:planId/shopping",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      const { meals, lines } = await shoppingFor(plan);
      res.json({
        status: true,
        data: {
          open: listOpen(plan),
          meals: await serializeMeals(meals),
          lines,
          have: (plan.shopping?.have ?? []).filter((key) => lines.some((l) => l.key === key)),
          extras: extrasOf(plan),
        },
      });
    },
  );

  // Make a list for these meals, or change which meals the open one is for (what was ticked and added stays).
  app.put(
    "/api/xenkitchen/plans/:planId/shopping/meals",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingMealsSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      const ids = [...new Set(xenKitchenShoppingMealsSchema.parse(req.body).meal_ids)];
      const known = await XenKitchenPlan.countDocuments({
        _id: { $in: ids },
        plan_id: plan._id,
        item_id: { $ne: null },
        bought_at: null,
      });
      if (known !== ids.length)
        throw new AppError(400, "Some of those meals changed. Check what is picked and try again.");
      await touch(plan._id, {
        $set: listOpen(plan)
          ? { "shopping.meal_ids": ids }
          : { shopping: { ...EMPTY_LIST, started_at: new Date(), meal_ids: ids } },
      });
      planChanged(plan);
      res.json({ status: true, message: "Saved" });
    },
  );

  // A list ends in one of two ways. Finished: every meal it was for is marked bought, whatever was ticked. Or discarded:
  // nothing is. Either way nothing on it is carried over to the next list, and the meals stay planned.
  app.post(
    "/api/xenkitchen/plans/:planId/shopping/finish",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      await touchList(plan._id, { $set: { shopping: EMPTY_LIST } });
      const { modifiedCount } = await XenKitchenPlan.updateMany(
        { _id: { $in: plan.shopping?.meal_ids ?? [] }, plan_id: plan._id, item_id: { $ne: null }, bought_at: null },
        { $set: { bought_at: new Date() } },
      );
      planChanged(plan);
      res.json({ status: true, data: { bought: modifiedCount } });
    },
  );

  app.delete(
    "/api/xenkitchen/plans/:planId/shopping",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    async (req, res) => {
      const plan = await loadPlan(callerId(req), req.params.planId as string);
      await touch(plan._id, { $set: { shopping: EMPTY_LIST } });
      planChanged(plan);
      res.json({ status: true, message: "Shopping list discarded" });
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
      await touchList(plan._id, have ? { $addToSet: { "shopping.have": key } } : { $pull: { "shopping.have": key } });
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
      await touchList(plan._id, { $push: { "shopping.extras": { _id, text, done: false, added_by: uid } } });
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

  // Export what is left to buy to XenNote: a checklist note of the caller's own, in no notebook and shared with nobody.
  // Nothing ties it to the list afterwards.
  app.post(
    "/api/xenkitchen/plans/:planId/shopping/export",
    authenticateToken,
    validateParams(xenKitchenMealPlanParamSchema),
    validate(xenKitchenShoppingExportSchema),
    async (req, res) => {
      const uid = callerId(req);
      const { title } = xenKitchenShoppingExportSchema.parse(req.body);
      const plan = await loadPlan(uid, req.params.planId as string);
      const lines = toBuy((await shoppingFor(plan)).lines, plan);
      if (lines.length === 0) throw new AppError(400, "There is nothing left to buy on this list");
      const note = await XenNote.create({
        owner_id: uid,
        updated_by: uid,
        type: "checklist",
        title,
        checklist: lines.slice(0, MAX_CHECKLIST_ITEMS).map((line) => ({ text: shoppingLineText(line), done: false })),
      });
      SocketManager.getInstance().notifyXenNoteUpdate([uid]);
      res.status(201).json({ status: true, data: { note_id: note.id as string } });
    },
  );
};
