import { addDays, differenceInCalendarDays, format, isSameDay, parseISO, startOfDay, startOfWeek } from "date-fns";
import { PLAN_VIEW_MAX_DAYS } from "@shared/xenkitchen/shopping";

// A meal plan is one calendar: any day can have meals. The plan page shows it a week at a time, and the plan's
// shopping list is for whichever days are picked.

export const DAY = "yyyy-MM-dd";
export const today = () => startOfDay(new Date());
export const weekOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

/** The day a parameter like "2026-03-04" means, or null when it is missing or not a date. */
export function dayFromParam(value: string | null | undefined): Date | null {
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

/** The seven days of the week starting on `weekStart`. */
export function weekRange(weekStart: Date) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return { days, from: format(days[0], DAY), to: format(days[6], DAY), label: rangeLabel(days[0], days[6]) };
}

export const planPath = (planId: string, week?: string) =>
  `/internal/xenkitchen/plan?plan=${planId}${week ? `&week=${week}` : ""}`;
export const shoppingPath = (planId: string) => `/internal/xenkitchen/plan/shopping?plan=${planId}`;
