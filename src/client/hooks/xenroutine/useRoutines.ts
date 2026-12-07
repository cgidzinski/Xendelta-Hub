import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosProgressEvent } from "axios";
import { enqueueSnackbar } from "notistack";
import { apiClient } from "../../config/api";
import { ApiResponse } from "../../types/api";
import { liveQuery } from "../liveQuery";
import type { Cosmetics } from "@shared/cosmetics";

export type IntervalUnit = "days" | "weeks" | "months" | "years";
export type DueStatus = "ok" | "due_soon" | "overdue";

export interface RoutineChannels {
  inapp: boolean;
  push: boolean;
  email: boolean;
}

export interface RoutineMember {
  user_id: string;
  role: "owner" | "editor";
  username: string;
  avatar: string | null;
  cosmetics?: Cosmetics;
}

export interface RoutineHistoryEntry {
  action: "done" | "postponed";
  at: string;
  by_user?: string;
  by_username?: string | null;
  note?: string;
  due_at?: string;
  /** Set when a later occurrence was completed ahead of its time. */
  occurrence_at?: string;
  /** For a routine with a checklist: the steps ticked off when it was done, and how many there were. */
  steps_done?: string[];
  steps_total?: number;
  /** Photos taken when it was marked done: a short-lived link each, in the order they were added. */
  images?: Array<{ file_id: string; url: string; thumbUrl?: string | null }>;
}

/** One step of a routine's checklist. `done` is the tick for the occurrence that is due now. */
export interface RoutineChecklistItem {
  _id: string;
  text: string;
  done: boolean;
}

export interface RoutineThreshold {
  unit: string;
  every: number;
  last_done_value: number;
  current_value: number;
  target: number;
}

export interface Routine {
  _id: string;
  name: string;
  category: string;
  notes: string;
  checklist: RoutineChecklistItem[];
  /** "threshold" routines repeat by a reading (km, hours...) instead of by time. */
  kind: "interval" | "threshold";
  interval: { every: number; unit: IntervalUnit };
  /** Threshold routines only: due when current_value reaches `target` (last done reading + every). */
  threshold: RoutineThreshold | null;
  last_done_at: string | null;
  due_at: string;
  enabled: boolean;
  /** Put away: hidden from the Routines list unless asked for, paused, history kept. */
  archived: boolean;
  remind_again_days: number;
  status: DueStatus;
  /** Positions (2 = the occurrence after due_at) already completed ahead of time; hidden from the projection. */
  done_ahead_indices?: number[];
  is_owner: boolean;
  /** remind_hour: this routine's reminder hour for me, or null for my usual time. */
  my_notifications: { muted: boolean; lead_days: number; activity: boolean; remind_hour: number | null } | null;
  members: RoutineMember[];
  history: RoutineHistoryEntry[];
}

export interface RoutineInput {
  name: string;
  category?: string;
  notes?: string;
  /** The steps, in order. A step that keeps its `_id` keeps its tick; leave the field out to keep the steps as they are. */
  checklist?: Array<{ _id?: string; text: string }>;
  kind?: "interval" | "threshold";
  interval?: { every: number; unit: IntervalUnit };
  threshold?: { unit: string; every: number; last_done_value: number; current_value: number };
  due_at?: string;
  last_done_at?: string;
  remind_again_days?: number;
  /** Create only: the creator's reminder hour for this routine. */
  remind_hour?: number | null;
}

export const routineKeys = {
  all: ["xenroutine"] as const,
  list: () => [...routineKeys.all, "routines"] as const,
};

const base = "/api/xenroutine/routines";

export function useRoutines() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: routineKeys.list(),
    queryFn: async () => (await apiClient.get<ApiResponse<{ routines: Routine[] }>>(base)).data.data!.routines,
    ...liveQuery,
  });
  return { routines: data ?? [], isLoading, isError, error, refetch };
}

// Every mutation refetches the list: the server derives status, history and member names,
// so patching the cache locally would just re-implement that.
function useRoutineMutation<TVars>(fn: (v: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: routineKeys.all }),
  });
}

export const useCreateRoutine = () => useRoutineMutation((input: RoutineInput) => apiClient.post(base, input));

export const useUpdateRoutine = () =>
  useRoutineMutation(
    (v: {
      id: string;
      patch: Omit<Partial<RoutineInput>, "threshold"> & {
        enabled?: boolean;
        archived?: boolean;
        threshold?: Partial<NonNullable<RoutineInput["threshold"]>>;
      };
    }) => apiClient.put(`${base}/${v.id}`, v.patch),
  );

/** Log a reading (odometer, hour meter) on a threshold routine; reaching its target makes it due. */
export const useLogReading = () =>
  useRoutineMutation((v: { id: string; value: number }) =>
    apiClient.post(`${base}/${v.id}/reading`, { value: v.value }),
  );

/**
 * Tick or untick one step for the occurrence that is due now (anyone on the routine can). The tick shows at once and the
 * server catches up; if it fails, or when it settles, the list is refetched so it shows what is really saved.
 */
export function useToggleChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; itemId: string; done: boolean }) =>
      apiClient.put(`${base}/${v.id}/checklist/${v.itemId}`, { done: v.done }),
    onMutate: (v) => {
      qc.setQueryData<Routine[]>(routineKeys.list(), (routines) =>
        routines?.map((r) =>
          r._id === v.id
            ? { ...r, checklist: r.checklist.map((c) => (c._id === v.itemId ? { ...c, done: v.done } : c)) }
            : r,
        ),
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: routineKeys.all }),
  });
}

export const useDeleteRoutine = () => useRoutineMutation((id: string) => apiClient.delete(`${base}/${id}`));

// Deliberately does NOT refetch on success: the Overview card plays an exit animation
// first and then calls useInvalidateRoutines, otherwise the card would vanish mid-slide.
// With photos it is sent as a form (the browser allows it the long upload timeout), otherwise as plain JSON.
export const useCompleteRoutine = () =>
  useMutation({
    mutationFn: async (v: {
      id: string;
      note?: string;
      done_at?: string;
      occurrence?: number;
      expected_due_at?: string;
      /** Threshold routines: the reading it was done at. */
      reading?: number;
      images?: File[];
      onUploadProgress?: (e: AxiosProgressEvent) => void;
    }) => {
      const fields = {
        note: v.note,
        done_at: v.done_at,
        occurrence: v.occurrence,
        expected_due_at: v.expected_due_at,
        reading: v.reading,
      };
      const url = `${base}/${v.id}/complete`;
      if (!v.images || v.images.length === 0) {
        await apiClient.post(url, fields);
        return;
      }
      const form = new FormData();
      for (const [key, value] of Object.entries(fields))
        if (value !== undefined && value !== "") form.append(key, String(value));
      v.images.forEach((file) => form.append("images", file));
      await apiClient.post(url, form, { onUploadProgress: v.onUploadProgress });
    },
  });

/** Take back the latest completion (the caller's own, within ten minutes). The list is refetched when it settles. */
export function useUndoRoutineCompletion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.post(`${base}/${id}/undo`),
    // Shown here, not at the call, because the card that offered the undo has usually left by the time it runs.
    onError: (e: any) => enqueueSnackbar(e?.response?.data?.message ?? "Couldn't undo that", { variant: "error" }),
    onSettled: () => qc.invalidateQueries({ queryKey: routineKeys.all }),
  });
}

export function useInvalidateRoutines() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: routineKeys.all });
}

export const usePostponeRoutine = () =>
  useRoutineMutation((v: { id: string; days?: number; until?: string; note?: string }) =>
    apiClient.post(`${base}/${v.id}/postpone`, { days: v.days, until: v.until, note: v.note }),
  );

export const useSetRoutineNotifications = () =>
  useRoutineMutation(
    (v: {
      id: string;
      muted?: boolean;
      remind_again_days?: number;
      lead_days?: number;
      activity?: boolean;
      remind_hour?: number | null;
    }) =>
      apiClient.put(`${base}/${v.id}/notifications`, {
        muted: v.muted,
        remind_again_days: v.remind_again_days,
        lead_days: v.lead_days,
        activity: v.activity,
        remind_hour: v.remind_hour,
      }),
  );

export const useShareRoutine = () =>
  useRoutineMutation((v: { id: string; userIds: string[] }) =>
    apiClient.post(`${base}/${v.id}/share`, { userIds: v.userIds }),
  );

export const useUnshareRoutine = () =>
  useRoutineMutation((v: { id: string; userId: string }) => apiClient.delete(`${base}/${v.id}/share/${v.userId}`));

/** "46,200 km" */
export const readingText = (value: number, unit: string) => `${value.toLocaleString()}${unit ? ` ${unit}` : ""}`;

/** "Every 5,000 km" for a threshold routine. */
export function thresholdLabel(t: RoutineThreshold): string {
  return `Every ${readingText(t.every, t.unit)}`;
}

export function intervalLabel(i: Routine["interval"]): string {
  const unit = i.every === 1 ? i.unit.replace(/s$/, "") : i.unit;
  return i.every === 1 ? `Every ${unit}` : `Every ${i.every} ${unit}`;
}

// ---- Reminder settings (per user) -----------------------------------------------------

export interface RoutineSettings {
  remind_hour: number;
  /** How this person is reached, for every routine. */
  channels: RoutineChannels;
  /** What the browser last reported; only used when the Profile timezone is empty. */
  browser_timezone: string | null;
  profile_timezone: string | null;
  /** The zone reminders are actually scheduled in. */
  timezone: string;
}

export const routineSettingsKey = [...routineKeys.all, "settings"] as const;

export function useRoutineSettings() {
  const { data, isLoading } = useQuery({
    queryKey: routineSettingsKey,
    queryFn: async () =>
      (await apiClient.get<ApiResponse<{ settings: RoutineSettings }>>("/api/xenroutine/settings")).data.data!.settings,
    ...liveQuery,
  });
  return { settings: data, isLoading };
}

export function useSaveRoutineSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Pick<RoutineSettings, "remind_hour" | "channels" | "browser_timezone">>) =>
      (await apiClient.put<ApiResponse<{ settings: RoutineSettings }>>("/api/xenroutine/settings", patch)).data.data!
        .settings,
    onSuccess: (settings) => qc.setQueryData(routineSettingsKey, settings),
  });
}
