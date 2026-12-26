import { differenceInCalendarDays, format, isSameDay, startOfDay } from "date-fns";

// A meal plan is one calendar: any day can have meals. The plan page starts at today and goes on as it is scrolled.

export const DAY = "yyyy-MM-dd";
export const today = () => startOfDay(new Date());

/** "Today", "Tomorrow", or "Tuesday, Dec 29". */
export function dayLabel(day: Date) {
  const away = differenceInCalendarDays(day, today());
  return away === 0 ? "Today" : away === 1 ? "Tomorrow" : format(day, "EEEE, MMM d");
}

/** "Dec 24", "Dec 24 – 27" or "Dec 24 – Jan 2". */
export function rangeLabel(from: Date, to: Date) {
  if (isSameDay(from, to)) return format(from, "MMM d");
  return `${format(from, "MMM d")} – ${format(to, from.getMonth() === to.getMonth() ? "d" : "MMM d")}`;
}

export const planPath = (planId: string) => `/internal/xenkitchen/plan?plan=${planId}`;
/** Where what to shop for is picked. */
export const shopPath = (planId: string) => `/internal/xenkitchen/plan/shop?plan=${planId}`;
/** The open shopping list. */
export const shoppingPath = (planId: string) => `/internal/xenkitchen/plan/shopping?plan=${planId}`;
