import { z } from "zod";
import { objectIdSchema } from "./core";
import { PLAN_SLOTS, PLAN_TEXT_MAX } from "../../../shared/xenkitchen/shopping";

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

export const xenKitchenPlanBookParamSchema = z.object({ bookId: objectIdSchema });
export const xenKitchenPlanEntryParamSchema = z.object({ entryId: objectIdSchema });
export const xenKitchenPlanRangeQuerySchema = range;
export const xenKitchenPlanShoppingSchema = range;
/** When in the day a meal is: optional, "" means no particular time. */
const slot = z.enum(PLAN_SLOTS);
// A planned meal is a recipe from the book, or a line of text for a meal with no recipe ("Leftovers").
export const xenKitchenPlanCreateSchema = z
  .object({
    date: day,
    item_id: objectIdSchema.optional(),
    text: z.string().trim().min(1).max(PLAN_TEXT_MAX).optional(),
    slot: slot.optional(),
    servings: servings.nullable().optional(),
  })
  .refine((v) => !!v.item_id !== !!v.text, "Pick a recipe or type what the meal is");

// The shopping list for a week. A line's key is its ingredient and unit (shared/xenkitchen/shopping.ts).
const lineKeys = z.array(z.string().max(200)).max(500);
export const xenKitchenShoppingHaveSchema = range.and(z.object({ have: lineKeys }));
export const xenKitchenShoppingSendSchema = range.and(
  z.object({
    have: lineKeys,
    /** People to share the note with, as editors. */
    share: z.array(objectIdSchema).max(20).default([]),
    title: z.string().trim().min(1).max(120),
  }),
);
// Copy the seven days starting `from` onto the seven days starting `to`.
export const xenKitchenPlanCopySchema = z
  .object({ from: day, to: day })
  .refine((v) => v.from !== v.to, "Pick a different week to copy to");
export const xenKitchenPlanUpdateSchema = z
  .object({ date: day.optional(), servings: servings.nullable().optional(), slot: slot.optional() })
  .refine((v) => v.date !== undefined || v.servings !== undefined || v.slot !== undefined, "Nothing to change");
