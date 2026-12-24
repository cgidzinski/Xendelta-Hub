import { addDays, differenceInCalendarDays, format, isSameDay, parseISO, startOfDay } from "date-fns";
import { PLAN_VIEW_MAX_DAYS } from "@shared/xenkitchen/shopping";

// The meal plan shows a run of days and a shopping list covers one, each from any day and for any number of days.
// Both are kept in the address, so a link (from a note, or between the two pages) opens the same days.

export const DAY = "yyyy-MM-dd";
export const today = () => startOfDay(new Date());

/** The day a parameter like "2026-03-04" means, or null when it is missing or not a date. */
export function dayFromParam(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = parseISO(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const clampDays = (n: number) => Math.min(PLAN_VIEW_MAX_DAYS, Math.max(1, Math.round(n) || 1));
/** How many days two days cover, counting both. */
export const countDays = (from: Date, to: Date) => differenceInCalendarDays(to, from) + 1;

/** "Dec 24", "Dec 24 – 27" or "Dec 24 – Jan 2". */
export function rangeLabel(from: Date, to: Date) {
  if (isSameDay(from, to)) return format(from, "MMM d");
  return `${format(from, "MMM d")} – ${format(to, from.getMonth() === to.getMonth() ? "d" : "MMM d")}`;
}

/** A run of `count` days starting at `start`. */
export function daysFrom(start: Date, count: number) {
  const days = Array.from({ length: clampDays(count) }, (_, i) => addDays(start, i));
  const last = days[days.length - 1];
  return { days, from: format(start, DAY), to: format(last, DAY), label: rangeLabel(start, last) };
}

export const planPath = (bookId: string, from: string, days?: number) =>
  `/internal/xenkitchen/plan?book=${bookId}&from=${from}${days ? `&days=${days}` : ""}`;
export const shoppingPath = (bookId: string, from: string, to: string) =>
  `/internal/xenkitchen/plan/shopping?book=${bookId}&from=${from}&to=${to}`;
