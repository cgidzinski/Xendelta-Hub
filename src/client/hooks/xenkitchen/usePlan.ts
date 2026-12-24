import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
}

export interface ShoppingListResult {
  /** The days being shopped for. */
  from: string;
  to: string;
  /** Those days are over: time to start a new list. */
  passed: boolean;
  /** False while this is only a preview of what a list would hold: nobody has made it yet. */
  started: boolean;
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

/** One plan as the XenKitchen page shows it. */
export interface PlanOverview {
  _id: string;
  name: string;
  people: number;
  today: Array<{ title: string; slot: PlanSlot; item_id: string | null }>;
  /** Null unless a list was made and still has things to buy. */
  shopping: { from: string; to: string; to_buy: number; total: number } | null;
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

/** The meals on a plan between two days (inclusive). */
export const usePlan = (planId: string | undefined, from: string, to: string) =>
  useQuery({
    queryKey: planKeys.range(planId ?? "", from, to),
    queryFn: async () =>
      (await api.get<{ entries: PlanEntry[] }>(`/api/xenkitchen/plans/${planId}/meals`, { params: { from, to } }))
        .entries,
    enabled: !!planId && !!from && !!to,
    ...liveQuery,
  });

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
  usePlanMutation((v: { id: string; date?: string; servings?: number | null; slot?: PlanSlot }) =>
    api.put(`/api/xenkitchen/plan/${v.id}`, { date: v.date, servings: v.servings, slot: v.slot }),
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

/**
 * A plan's shopping list, shared by everyone on it: the days it is for, what the recipes planned in them need, what is
 * ticked, what was added by hand, and the note I exported it to. `today` is my calendar day. It is under the plan's
 * key, so it is made again when the plan changes.
 */
export const useShoppingList = (planId: string | undefined, today: string) =>
  useQuery({
    queryKey: [...planKeys.shopping(planId ?? ""), today],
    queryFn: () => api.post<ShoppingListResult>(base(planId!), { today }),
    enabled: !!planId,
    ...liveQuery,
  });

/** Choose the days to shop for. `fresh` starts a new shop: ticks are cleared and bought extras dropped. */
export const useSetShoppingDays = () =>
  usePlanMutation((v: { planId: string; from: string; to: string; fresh?: boolean }) =>
    api.put(`${base(v.planId)}/days${v.fresh ? "?fresh=1" : ""}`, { from: v.from, to: v.to }),
  );

/** Discard a plan's shopping list: its days, ticks and hand-added things. The meals stay planned. */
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

/** Export what is left to buy to XenNote, shared with the people picked; again later, it updates the same note. */
export function useSendShoppingList() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ListRef & { today: string; share: string[]; title: string }) =>
      api.post<{ note_id: string; made: boolean }>(`${base(v.planId)}/send`, {
        today: v.today,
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
