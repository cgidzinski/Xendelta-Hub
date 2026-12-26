import { queryOptions, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../config/api";
import { liveQuery } from "../liveQuery";
import { xennoteKeys } from "../xennote/keys";
import type { PlanSlot, ShoppingLine } from "@shared/xenkitchen/shopping";
import type { Cosmetics } from "@shared/cosmetics";

// XenKitchen meal plans: named calendars of meals with their own people, and each plan's shopping list.

export interface MealPlanPerson {
  user_id: string;
  username: string;
  avatar: string | null;
  cosmetics?: Cosmetics;
}

export interface MealPlan {
  _id: string;
  name: string;
  /** Who made it. The only thing kept for them is renaming it. */
  owner_id: string;
  members: MealPlanPerson[];
}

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
  /** The colour of the recipe's category. */
  color: string | null;
  /** The icon of the recipe's category. */
  icon: string | null;
  /** A small version of the recipe's first photo. */
  photo: string | null;
  /** Its ingredients are bought, so it isn't offered to shop for. */
  bought: boolean;
}

export interface ShoppingListResult {
  /** Whether the plan has a list on the go. When false, everything below is empty. */
  open: boolean;
  /** The recipes the list is for, in the order they are planned. */
  meals: PlanEntry[];
  lines: ShoppingLine[];
  /** Keys of the lines someone ticked as got. */
  have: string[];
  /** Things added by hand. */
  extras: ShoppingExtra[];
}

export interface ShoppingExtra {
  _id: string;
  text: string;
  done: boolean;
}

type OverviewMeal = Pick<PlanEntry, "title" | "slot" | "item_id" | "color" | "icon" | "photo">;

/** One plan as the XenKitchen page shows it. */
export interface PlanOverview {
  _id: string;
  name: string;
  people: number;
  today: OverviewMeal[];
  /** The first day after today with something planned, within a week. */
  next: { date: string; meals: OverviewMeal[] } | null;
  /** Null unless a list is open: how many of its things are got. */
  shopping: { got: number; total: number } | null;
}

const planKeys = {
  all: ["xenkitchen", "plan"] as const,
  list: () => [...planKeys.all, "plans"] as const,
  overview: (today: string) => [...planKeys.all, "overview", today] as const,
  range: (planId: string, from: string, to: string) => [...planKeys.all, "meals", planId, from, to] as const,
  shopping: (planId: string) => [...planKeys.all, "shopping", planId] as const,
};

/** Everything under the plan key is fetched again after a change: the server decides what is still valid. */
function usePlanMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: planKeys.all }) });
}

/** The meal plans I am on. There is always at least one. */
export const useMealPlans = () =>
  useQuery({
    queryKey: planKeys.list(),
    queryFn: async () => (await api.get<{ plans: MealPlan[] }>("/api/xenkitchen/plans")).plans,
    ...liveQuery,
  });

export const useCreateMealPlan = () =>
  usePlanMutation(async (name: string) => (await api.post<{ plan: MealPlan }>("/api/xenkitchen/plans", { name })).plan);

export const useRenameMealPlan = () =>
  usePlanMutation((v: { planId: string; name: string }) =>
    api.put(`/api/xenkitchen/plans/${v.planId}`, { name: v.name }),
  );

export const useAddPlanPeople = () =>
  usePlanMutation((v: { planId: string; userIds: string[] }) =>
    api.post(`/api/xenkitchen/plans/${v.planId}/people`, { userIds: v.userIds }),
  );

/** Take someone off a plan, or leave it myself. */
export const useRemovePlanPerson = () =>
  usePlanMutation((v: { planId: string; userId: string }) =>
    api.delete(`/api/xenkitchen/plans/${v.planId}/people/${v.userId}`),
  );

const planRange = (planId: string | undefined, from: string, to: string) =>
  queryOptions({
    queryKey: planKeys.range(planId ?? "", from, to),
    queryFn: async () =>
      (await api.get<{ entries: PlanEntry[] }>(`/api/xenkitchen/plans/${planId}/meals`, { params: { from, to } }))
        .entries,
    enabled: !!planId && !!from && !!to,
    ...liveQuery,
  });

/** The meals on a plan between two days (inclusive). */
export const usePlan = (planId: string | undefined, from: string, to: string) => useQuery(planRange(planId, from, to));

/** The meals on a plan in several runs of days, each fetched on its own so more can be added as the plan is scrolled. */
export const usePlanRanges = (planId: string, ranges: Array<{ from: string; to: string }>) =>
  useQueries({ queries: ranges.map((r) => planRange(planId, r.from, r.to)) });

export const useAddPlanEntry = () =>
  usePlanMutation(
    (v: {
      planId: string;
      date: string;
      /** A recipe, or `text` for a meal without one. */
      item_id?: string | null;
      text?: string;
      slot?: PlanSlot;
      servings?: number | null;
    }) =>
      api.post(`/api/xenkitchen/plans/${v.planId}/meals`, {
        date: v.date,
        ...(v.item_id ? { item_id: v.item_id, servings: v.servings } : { text: v.text }),
        slot: v.slot,
      }),
  );

/** Copy the `days` days starting `from` onto those starting `to` (both "yyyy-MM-dd"). Meals already there stay. */
export const useCopyPlanDays = () =>
  usePlanMutation(
    async (v: { planId: string; from: string; to: string; days: number }) =>
      await api.post<{ copied: number; skipped: number }>(`/api/xenkitchen/plans/${v.planId}/copy`, {
        from: v.from,
        to: v.to,
        days: v.days,
      }),
  );

export const useUpdatePlanEntry = () =>
  usePlanMutation(
    ({ id, ...change }: { id: string; date?: string; servings?: number | null; slot?: PlanSlot; bought?: boolean }) =>
      api.put(`/api/xenkitchen/plan/${id}`, change),
  );

export const useRemovePlanEntry = () => usePlanMutation((id: string) => api.delete(`/api/xenkitchen/plan/${id}`));

/** Every plan I am on, with today's meals and the shopping list that is under way, if any. `today` is my calendar day. */
export const usePlansOverview = (today: string) =>
  useQuery({
    queryKey: planKeys.overview(today),
    queryFn: async () =>
      (await api.get<{ plans: PlanOverview[] }>("/api/xenkitchen/plans/overview", { params: { today } })).plans,
    ...liveQuery,
  });

const base = (planId: string) => `/api/xenkitchen/plans/${planId}/shopping`;

/** A plan's shopping list, shared by everyone on it. Under the plan's key, so it is read again when the plan changes. */
export const useShoppingList = (planId: string | undefined) =>
  useQuery({
    queryKey: planKeys.shopping(planId ?? ""),
    queryFn: () => api.get<ShoppingListResult>(base(planId!)),
    enabled: !!planId,
    ...liveQuery,
  });

/** Make a list for these planned meals, or change which ones the open list is for. */
export const useSetShoppingMeals = () =>
  usePlanMutation((v: { planId: string; meal_ids: string[] }) =>
    api.put(`${base(v.planId)}/meals`, { meal_ids: v.meal_ids }),
  );

/** End the list with every meal it is for marked bought. */
export const useFinishShopping = () =>
  usePlanMutation((planId: string) => api.post<{ bought: number }>(`${base(planId)}/finish`));

/** End the list with nothing marked bought. The meals stay planned. */
export const useDiscardShoppingList = () => usePlanMutation((planId: string) => api.delete(base(planId)));

type ListRef = { planId: string };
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
      const key = planKeys.shopping(v.planId);
      await qc.cancelQueries({ queryKey: key });
      qc.setQueriesData<ShoppingListResult>({ queryKey: key }, (old) => old && apply(old, v));
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: SHOPPING_CHANGE }) <= 1) return qc.invalidateQueries({ queryKey: planKeys.all });
    },
  });
}

/** Tick a line as got (already at home, or bought), or untick it. */
export const useTickShoppingLine = () =>
  useShoppingChange(
    (v: ListRef & { key: string; have: boolean }) => api.put(`${base(v.planId)}/have`, { key: v.key, have: v.have }),
    (list, v) => ({ ...list, have: v.have ? [...list.have, v.key] : list.have.filter((k) => k !== v.key) }),
  );

/** Add something to buy that no recipe asks for. */
export const useAddShoppingExtra = () =>
  useShoppingChange((v: ListRef & { text: string }) => api.post(`${base(v.planId)}/extras`, { text: v.text }));

export const useTickShoppingExtra = () =>
  useShoppingChange(
    (v: ListRef & { id: string; done: boolean }) => api.put(`${base(v.planId)}/extras/${v.id}`, { done: v.done }),
    (list, v) => ({ ...list, extras: list.extras.map((e) => (e._id === v.id ? { ...e, done: v.done } : e)) }),
  );

export const useRemoveShoppingExtra = () =>
  useShoppingChange(
    (v: ListRef & { id: string }) => api.delete(`${base(v.planId)}/extras/${v.id}`),
    (list, v) => ({ ...list, extras: list.extras.filter((e) => e._id !== v.id) }),
  );

/** Export what is left to buy to XenNote, as a new note of my own. */
export function useExportShoppingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ListRef & { title: string }) =>
      api.post<{ note_id: string }>(`${base(v.planId)}/export`, { title: v.title }),
    // The notes board has to know the note before it is opened there.
    onSuccess: () => qc.invalidateQueries({ queryKey: xennoteKeys.all }),
  });
}
