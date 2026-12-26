import { z } from "zod";
import { objectIdSchema } from "./core";
import {
  MEAL_PLAN_NAME_MAX,
  PLAN_SLOTS,
  PLAN_TEXT_MAX,
  PLAN_VIEW_MAX_DAYS,
  SHOPPING_EXTRA_MAX,
  SHOPPING_MEALS_MAX,
} from "../../../shared/xenkitchen/shopping";

// The XenKitchen meal plan. Dates are calendar days ("2026-03-04"); a range is at most about two months.
export const PLAN_MAX_DAYS = 62;
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-03-04")
  .refine(
    (v) =>
      !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v),
    "Not a real date",
  );

const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
const range = z
  .object({ from: day, to: day })
  .refine((r) => r.from <= r.to, "The end can't be before the start")
  .refine((r) => dayCount(r.from, r.to) <= PLAN_MAX_DAYS, `A range is at most ${PLAN_MAX_DAYS} days`);

const servings = z.number().min(0.25).max(1000);

export const xenKitchenMealPlanParamSchema = z.object({ planId: objectIdSchema });
export const xenKitchenMealPlanPersonParamSchema = z.object({ planId: objectIdSchema, userId: objectIdSchema });
export const xenKitchenPlanEntryParamSchema = z.object({ entryId: objectIdSchema });
export const xenKitchenMealPlanSchema = z.object({ name: z.string().trim().min(1).max(MEAL_PLAN_NAME_MAX) });
export const xenKitchenMealPlanPeopleSchema = z.object({ userIds: z.array(objectIdSchema).min(1).max(20) });
export const xenKitchenPlanRangeQuerySchema = range;
/** `today` is the caller's calendar day. */
export const xenKitchenPlanOverviewQuerySchema = z.object({ today: day });
/** When in the day a meal is: optional, "" means no particular time. */
const slot = z.enum(PLAN_SLOTS);
// A planned meal is a recipe, or a line of text for a meal with no recipe ("Leftovers").
export const xenKitchenPlanCreateSchema = z
  .object({
    date: day,
    item_id: objectIdSchema.optional(),
    text: z.string().trim().min(1).max(PLAN_TEXT_MAX).optional(),
    slot: slot.optional(),
    servings: servings.nullable().optional(),
  })
  .refine((v) => !!v.item_id !== !!v.text, "Pick a recipe or type what the meal is");

// The plan's shopping list. A line's key is its ingredient and unit (shared/xenkitchen/shopping.ts).
/** The planned meals to shop for. */
export const xenKitchenShoppingMealsSchema = z.object({
  meal_ids: z.array(objectIdSchema).min(1).max(SHOPPING_MEALS_MAX),
});
/** Tick a line as got, or untick it. */
export const xenKitchenShoppingHaveSchema = z.object({ key: z.string().min(1).max(200), have: z.boolean() });
const extraText = z.string().trim().min(1).max(SHOPPING_EXTRA_MAX);
/** Something to buy that no recipe asks for. */
export const xenKitchenShoppingExtraCreateSchema = z.object({ text: extraText });
export const xenKitchenShoppingExtraParamSchema = z.object({ planId: objectIdSchema, extraId: objectIdSchema });
export const xenKitchenShoppingExtraUpdateSchema = z
  .object({ text: extraText.optional(), done: z.boolean().optional() })
  .refine((v) => v.text !== undefined || v.done !== undefined, "Nothing to change");
/** Export the list as a note with this title. */
export const xenKitchenShoppingExportSchema = z.object({ title: z.string().trim().min(1).max(120) });
// Copy the `days` days starting `from` onto the same number of days starting `to`.
export const xenKitchenPlanCopySchema = z
  .object({ from: day, to: day, days: z.number().int().min(1).max(PLAN_VIEW_MAX_DAYS).default(7) })
  .refine((v) => v.from !== v.to, "Pick different days to copy to");
export const xenKitchenPlanUpdateSchema = z
  .object({
    date: day.optional(),
    servings: servings.nullable().optional(),
    slot: slot.optional(),
    /** Whether its ingredients are bought. */
    bought: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to change");
