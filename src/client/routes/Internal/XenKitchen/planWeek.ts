import { addDays, format, parseISO, startOfWeek } from "date-fns";

// The meal plan and its shopping list are for one book and one week, both kept in the address so a link (from a
// note, or between the two pages) opens the same week.

export const DAY = "yyyy-MM-dd";
export const weekOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

/** The Monday a `week` parameter means, or this week's when it is missing or not a date. */
export function weekFromParam(value: string | null): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = parseISO(value);
    if (!Number.isNaN(d.getTime())) return weekOf(d);
  }
  return weekOf(new Date());
}

export function weekRange(weekStart: Date) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return {
    days,
    from: format(days[0], DAY),
    to: format(days[6], DAY),
    label: `${format(days[0], "MMM d")} – ${format(days[6], days[0].getMonth() === days[6].getMonth() ? "d" : "MMM d")}`,
  };
}

export const planPath = (bookId: string, from: string) => `/internal/xenkitchen/plan?book=${bookId}&week=${from}`;
export const shoppingPath = (bookId: string, from: string) =>
  `/internal/xenkitchen/plan/shopping?book=${bookId}&week=${from}`;
