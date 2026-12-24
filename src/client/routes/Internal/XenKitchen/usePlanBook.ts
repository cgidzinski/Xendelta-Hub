import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { useLocalStorageState } from "../../../hooks/useLocalStorageState";
import { useKitchenBooks } from "../../../hooks/xenkitchen/useKitchen";
import { DAY, clampDays, dayFromParam, daysFrom, today } from "./planDays";

/**
 * The book and the days the meal plan is on: from the address, else the book last planned from, starting today, for
 * as many days as were last shown.
 */
export function usePlanBook() {
  const [params, setParams] = useSearchParams();
  const { books, isLoading } = useKitchenBooks();
  const [savedBook, setSavedBook] = useLocalStorageState<string>(
    "xenkitchen:plan:book",
    "",
    (v): v is string => typeof v === "string",
  );
  const [savedCount, setSavedCount] = useLocalStorageState<number>(
    "xenkitchen:plan:days",
    7,
    (v): v is number => typeof v === "number",
  );
  const book = books.find((b) => b._id === params.get("book")) ?? books.find((b) => b._id === savedBook) ?? books[0];
  // `week` is how older links named the first day.
  const start = dayFromParam(params.get("from")) ?? dayFromParam(params.get("week")) ?? today();
  const count = clampDays(Number(params.get("days")) || savedCount);

  const set = (next: { book?: string; from?: Date; days?: number }) => {
    const p = new URLSearchParams(params);
    p.delete("week");
    if (next.book) {
      setSavedBook(next.book);
      p.set("book", next.book);
    }
    if (next.from) p.set("from", format(next.from, DAY));
    else if (!p.has("from")) p.set("from", format(start, DAY));
    if (next.days) {
      setSavedCount(clampDays(next.days));
      p.set("days", String(clampDays(next.days)));
    }
    setParams(p, { replace: true });
  };

  return { books, book, isLoading, start, count, ...daysFrom(start, count), set };
}
