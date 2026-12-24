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
  /** Keys of the lines someone ticked as got. */
  have: string[];
  /** Things added by hand. */
  extras: ShoppingExtra[];
  /** The note I exported this list to, and how many changes exporting again would make. */
  note: { id: string; changes: number } | null;
}

export interface ShoppingExtra {
  _id: string;
  text: string;
  done: boolean;
}

/** A list the book has going: the days it covers and how far along it is. */
export interface ShoppingListSummary {
  from: string;
  to: string;
  total: number;
  got: number;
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

/** Copy the `days` days starting `from` onto those starting `to` (both "yyyy-MM-dd"). Meals already there stay. */
export const useCopyPlanDays = () =>
  usePlanMutation(
    async (v: { bookId: string; from: string; to: string; days: number }) =>
      await api.post<{ copied: number; skipped: number }>(`/api/xenkitchen/books/${v.bookId}/plan/copy`, {
        from: v.from,
        to: v.to,
        days: v.days,
      }),
  );

export const useUpdatePlanEntry = () =>
  usePlanMutation((v: { id: string; date?: string; servings?: number | null; slot?: PlanSlot }) =>
    api.put(`/api/xenkitchen/plan/${v.id}`, { date: v.date, servings: v.servings, slot: v.slot }),
  );

export const useRemovePlanEntry = () => usePlanMutation((id: string) => api.delete(`/api/xenkitchen/plan/${id}`));

const shoppingKey = (bookId: string, from: string, to: string) => [...planKeys.all, "shopping", bookId, from, to];

/**
 * The shopping list for the meals planned between two days, shared by everyone in the book: what is ticked, what was
 * added by hand, and the note I exported it to. It is under the plan's key, so it is made again when the plan changes.
 */
export const useShoppingList = (bookId: string | undefined, from: string, to: string) =>
  useQuery({
    queryKey: shoppingKey(bookId ?? "", from, to),
    queryFn: () => api.post<ShoppingListResult>(`/api/xenkitchen/books/${bookId}/plan/shopping-list`, { from, to }),
    enabled: !!bookId,
    ...liveQuery,
  });

/** The lists the book has going, most recently used first. */
export const useShoppingLists = (bookId: string | undefined) =>
  useQuery({
    queryKey: [...planKeys.all, "shopping-lists", bookId ?? ""],
    queryFn: async () =>
      (await api.get<{ lists: ShoppingListSummary[] }>(`/api/xenkitchen/books/${bookId}/plan/shopping-lists`)).lists,
    enabled: !!bookId,
    ...liveQuery,
  });

type ListRef = { bookId: string; from: string; to: string };
const SHOPPING_CHANGE = ["xenkitchen", "shopping-change"];

/**
 * A change to a shopping list. `apply` shows it at once; the list is fetched again when the last change in a quick
 * run of them has been saved, so ticking down a list doesn't flicker.
 */
function useShoppingChange<V extends ListRef>(
  fn: (v: V) => Promise<unknown>,
  apply?: (list: ShoppingListResult, v: V) => ShoppingListResult,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: SHOPPING_CHANGE,
    mutationFn: fn,
    onMutate: async (v) => {
      if (!apply) return;
      const key = shoppingKey(v.bookId, v.from, v.to);
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<ShoppingListResult>(key, (old) => old && apply(old, v));
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: SHOPPING_CHANGE }) <= 1) return qc.invalidateQueries({ queryKey: planKeys.all });
    },
  });
}

const base = (v: ListRef) => `/api/xenkitchen/books/${v.bookId}/plan/shopping-list`;

/** Tick a line as got (already at home, or bought), or untick it. */
export const useTickShoppingLine = () =>
  useShoppingChange(
    (v: ListRef & { key: string; have: boolean }) =>
      api.put(`${base(v)}/have`, { from: v.from, to: v.to, key: v.key, have: v.have }),
    (list, v) => ({ ...list, have: v.have ? [...list.have, v.key] : list.have.filter((k) => k !== v.key) }),
  );

/** Add something to buy that no recipe asks for. */
export const useAddShoppingExtra = () =>
  useShoppingChange((v: ListRef & { text: string }) =>
    api.post(`${base(v)}/extras`, { from: v.from, to: v.to, text: v.text }),
  );

export const useTickShoppingExtra = () =>
  useShoppingChange(
    (v: ListRef & { id: string; done: boolean }) => api.put(`${base(v)}/extras/${v.id}`, { done: v.done }),
    (list, v) => ({ ...list, extras: list.extras.map((e) => (e._id === v.id ? { ...e, done: v.done } : e)) }),
  );

export const useRemoveShoppingExtra = () =>
  useShoppingChange(
    (v: ListRef & { id: string }) => api.delete(`${base(v)}/extras/${v.id}`),
    (list, v) => ({ ...list, extras: list.extras.filter((e) => e._id !== v.id) }),
  );

/** Export what is left to buy to XenNote, shared with the people picked; again later, it updates the same note. */
export function useSendShoppingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ListRef & { share: string[]; title: string }) =>
      api.post<{ note_id: string; made: boolean }>(`${base(v)}/send`, {
        from: v.from,
        to: v.to,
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
