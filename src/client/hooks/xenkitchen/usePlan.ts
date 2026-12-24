import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../config/api";
import { liveQuery } from "../liveQuery";
import { xennoteKeys } from "../xennote/keys";
import type { PlanSlot, ShoppingLine } from "@shared/xenkitchen/shopping";

// The XenKitchen meal plan: recipes planned for days in a book, and the shopping list made from them.

export interface PlanEntry {
  _id: string;
  /** A calendar day, "2026-03-04". */
  date: string;
  /** The recipe, or null for a meal that is only text ("Leftovers"). */
  item_id: string | null;
  title: string;
  /** When in the day; "" for no particular time. */
  slot: PlanSlot;
  /** How many the meal is for; null = as the recipe is written. */
  servings: number | null;
  recipe_servings: number | null;
}

export interface ShoppingListResult {
  from: string;
  to: string;
  meals: number;
  lines: ShoppingLine[];
  /** Keys of the lines I said I already have. */
  have: string[];
  /** The note I sent this list to, and how many changes sending again would make. */
  note: { id: string; changes: number } | null;
}

const planKeys = {
  all: ["xenkitchen", "plan"] as const,
  range: (bookId: string, from: string, to: string) => [...planKeys.all, bookId, from, to] as const,
};

/** The meals planned in a book between two days (inclusive). */
export const usePlan = (bookId: string | undefined, from: string, to: string) =>
  useQuery({
    queryKey: planKeys.range(bookId ?? "", from, to),
    queryFn: async () =>
      (await api.get<{ entries: PlanEntry[] }>(`/api/xenkitchen/books/${bookId}/plan`, { params: { from, to } }))
        .entries,
    enabled: !!bookId,
    ...liveQuery,
  });

/** Every plan mutation refetches the plan: the server decides what is still valid (a deleted recipe drops out). */
function usePlanMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: planKeys.all }) });
}

export const useAddPlanEntry = () =>
  usePlanMutation(
    (v: {
      bookId: string;
      date: string;
      /** A recipe, or `text` for a meal without one. */
      item_id?: string | null;
      text?: string;
      slot?: PlanSlot;
      servings?: number | null;
    }) =>
      api.post(`/api/xenkitchen/books/${v.bookId}/plan`, {
        date: v.date,
        ...(v.item_id ? { item_id: v.item_id, servings: v.servings } : { text: v.text }),
        slot: v.slot,
      }),
  );

/** Copy the week starting `from` onto the week starting `to` (both "yyyy-MM-dd"). Meals already there are left alone. */
export const useCopyPlanWeek = () =>
  usePlanMutation(
    async (v: { bookId: string; from: string; to: string }) =>
      await api.post<{ copied: number; skipped: number }>(`/api/xenkitchen/books/${v.bookId}/plan/copy`, {
        from: v.from,
        to: v.to,
      }),
  );

export const useUpdatePlanEntry = () =>
  usePlanMutation((v: { id: string; date?: string; servings?: number | null; slot?: PlanSlot }) =>
    api.put(`/api/xenkitchen/plan/${v.id}`, { date: v.date, servings: v.servings, slot: v.slot }),
  );

export const useRemovePlanEntry = () => usePlanMutation((id: string) => api.delete(`/api/xenkitchen/plan/${id}`));

const shoppingKey = (bookId: string, from: string, to: string) => [...planKeys.all, "shopping", bookId, from, to];

/**
 * The shopping list for the meals planned between two days, with what I already have and the note I sent it to. It is
 * under the plan's key, so it is made again whenever the plan changes.
 */
export const useShoppingList = (bookId: string | undefined, from: string, to: string) =>
  useQuery({
    queryKey: shoppingKey(bookId ?? "", from, to),
    queryFn: () => api.post<ShoppingListResult>(`/api/xenkitchen/books/${bookId}/plan/shopping-list`, { from, to }),
    enabled: !!bookId,
    ...liveQuery,
  });

/** Remember what I already have for a week. */
export const useSaveShoppingHave = () =>
  usePlanMutation((v: { bookId: string; from: string; to: string; have: string[] }) =>
    api.put(`/api/xenkitchen/books/${v.bookId}/plan/shopping-list/have`, { from: v.from, to: v.to, have: v.have }),
  );

/** Send the list to XenNote, shared with the people picked; again later, it brings the same note up to date. */
export function useSendShoppingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { bookId: string; from: string; to: string; have: string[]; share: string[]; title: string }) =>
      api.post<{ note_id: string; made: boolean }>(`/api/xenkitchen/books/${v.bookId}/plan/shopping-list/send`, {
        from: v.from,
        to: v.to,
        have: v.have,
        share: v.share,
        title: v.title,
      }),
    // The notes board has to know the note before it is opened there.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: planKeys.all }),
        qc.invalidateQueries({ queryKey: xennoteKeys.all }),
      ]),
  });
}
