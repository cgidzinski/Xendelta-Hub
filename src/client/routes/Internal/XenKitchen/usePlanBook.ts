import { useSearchParams } from "react-router-dom";
import { useLocalStorageState } from "../../../hooks/useLocalStorageState";
import { useKitchenBooks } from "../../../hooks/xenkitchen/useKitchen";
import { DAY, weekFromParam, weekRange } from "./planWeek";
import { format } from "date-fns";

/** The book and week the meal plan pages are on: from the address, else the book last planned from and this week. */
export function usePlanBook() {
  const [params, setParams] = useSearchParams();
  const { books, isLoading } = useKitchenBooks();
  const [savedBook, setSavedBook] = useLocalStorageState<string>(
    "xenkitchen:plan:book",
    "",
    (v): v is string => typeof v === "string",
  );
  const book = books.find((b) => b._id === params.get("book")) ?? books.find((b) => b._id === savedBook) ?? books[0];
  const weekStart = weekFromParam(params.get("week"));

  const set = (next: { book?: string; week?: Date }) => {
    const p = new URLSearchParams(params);
    if (next.book) {
      setSavedBook(next.book);
      p.set("book", next.book);
    }
    if (next.week) p.set("week", format(next.week, DAY));
    setParams(p, { replace: true });
  };

  return { books, book, isLoading, weekStart, ...weekRange(weekStart), set };
}
