import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosProgressEvent } from "axios";
import { api, apiClient } from "../../config/api";
import { useSocketInvalidate } from "../useSocketEvent";
export type MemberRole = "owner" | "editor" | "viewer";
import type { FormContent } from "@shared/xenforms/form";
import type { Answers } from "@shared/xenforms/answers";
import type { FormSummary } from "@shared/xenforms/summary";
import type { TemplateKey } from "@shared/xenforms/templates";
import { xenformsKeys } from "./keys";

// XenForms data: every call the screens make, typed, with the cache keys from keys.ts.

export type Pictures = Record<string, { url: string; thumbUrl: string | null }>;

export interface FormSettings {
  accepting: boolean;
  close_at: string | null;
  max_responses: number | null;
  require_sign_in: boolean;
  one_per_person: boolean;
  allow_edit: boolean;
  show_summary: boolean;
  show_progress: boolean;
  confirmation: string;
}

export interface FormQuiz {
  enabled: boolean;
  release: "immediately" | "later";
  show_correct: boolean;
}

export interface FormMember {
  user_id: string;
  role: MemberRole;
  username: string;
  avatar: string | null;
}

/** A form as its members see it. */
export interface XenFormDetail {
  _id: string;
  name: string;
  description: string;
  content: FormContent;
  version: number;
  theme: { accent: string; header_file_id: string | null };
  settings: FormSettings;
  quiz: FormQuiz;
  my_role: MemberRole;
  response_count: number;
  last_response_at: string | null;
  closed_reason: string | null;
  pictures: Pictures;
  members: FormMember[];
  share: { enabled: boolean; token: string | null };
}

/** A row in the forms list. */
export interface XenFormRow {
  _id: string;
  name: string;
  accent: string;
  my_role: MemberRole;
  response_count: number;
  last_response_at: string | null;
  shared: boolean;
  closed: boolean;
  close_at: string | null;
}

/** A form as anyone with its link sees it (no answer key, no people). */
export interface PublicXenForm {
  name: string;
  description: string;
  content: FormContent;
  theme: { accent: string; header_file_id: string | null };
  pictures: Pictures;
  settings: Pick<FormSettings, "require_sign_in" | "one_per_person" | "allow_edit" | "show_summary" | "show_progress">;
  quiz: { enabled: boolean; release: "immediately" | "later" };
  closed_reason: string | null;
}

/** A responder's marks, once released. */
export interface QuizResult {
  score: number;
  max: number;
  questions: Array<{
    id: string;
    title: string;
    points: number;
    max: number;
    correct: boolean;
    feedback?: string;
    correct_answer?: string;
  }>;
}

export interface SubmitResult {
  response_id?: string;
  edit_token: string | null;
  result: QuizResult | null;
  confirmation: string | null;
}

export interface FormResponse {
  _id: string;
  answers: Answers;
  submitted_at: string;
  updated_at: string;
  score: number | null;
  max_score: number | null;
  released: boolean;
  respondent: string | null;
}

export type FormUpdate = Partial<{
  name: string;
  description: string;
  content: FormContent;
  theme: { accent: string };
  settings: Partial<FormSettings>;
  quiz: Partial<FormQuiz>;
}>;

const base = "/api/xenforms";

// ---------- lists and forms ----------

export function useXenForms() {
  useSocketInvalidate("xenforms:forms_updated", [xenformsKeys.list()]);
  return useQuery({
    queryKey: xenformsKeys.list(),
    queryFn: async () => (await api.get<{ forms: XenFormRow[] }>(`${base}/forms`)).forms,
  });
}

export function useXenForm(id: string | undefined) {
  useSocketInvalidate<{ formId: string }>(
    "xenforms:form_update",
    [xenformsKeys.form(id ?? "")],
    (d) => d?.formId === id,
  );
  return useQuery({
    queryKey: xenformsKeys.form(id ?? ""),
    queryFn: async () => (await api.get<{ form: XenFormDetail }>(`${base}/forms/${id}`)).form,
    enabled: !!id,
  });
}

/** Writes a fresh form into the cache, so the screens show what the server saved. */
function useStoreForm() {
  const queryClient = useQueryClient();
  return (form: XenFormDetail) => {
    queryClient.setQueryData(xenformsKeys.form(form._id), form);
    queryClient.invalidateQueries({ queryKey: xenformsKeys.list() });
  };
}

export function useCreateXenForm() {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (template: TemplateKey) =>
      (await api.post<{ form: XenFormDetail }>(`${base}/forms`, { template })).form,
    onSuccess: store,
  });
}

export function useUpdateXenForm(id: string) {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (update: FormUpdate) =>
      (await api.put<{ form: XenFormDetail }>(`${base}/forms/${id}`, update)).form,
    onSuccess: store,
  });
}

export function useDuplicateXenForm() {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<{ form: XenFormDetail }>(`${base}/forms/${id}/duplicate`)).form,
    onSuccess: store,
  });
}

export function useDeleteXenForm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => api.delete(`${base}/forms/${id}`),
    onSuccess: (_d, id) => {
      queryClient.removeQueries({ queryKey: xenformsKeys.form(id) });
      queryClient.invalidateQueries({ queryKey: xenformsKeys.list() });
    },
  });
}

// ---------- sharing ----------

export function useFormShare(id: string) {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (action: "enable" | "disable" | "rotate") => {
      const url = `${base}/forms/${id}/share${action === "rotate" ? "/rotate" : ""}`;
      const res =
        action === "disable"
          ? await api.delete<{ form: XenFormDetail }>(url)
          : await api.post<{ form: XenFormDetail }>(url);
      return res.form;
    },
    onSuccess: store,
  });
}

export function useAddFormMembers(id: string) {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (body: { userIds: string[]; role: "editor" | "viewer" }) =>
      (await api.post<{ form: XenFormDetail }>(`${base}/forms/${id}/members`, body)).form,
    onSuccess: store,
  });
}

export function useChangeFormMemberRole(id: string) {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: MemberRole }) =>
      (await api.put<{ form: XenFormDetail }>(`${base}/forms/${id}/members/${userId}`, { role })).form,
    onSuccess: store,
  });
}

export function useRemoveFormMember(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => api.delete<{ form?: XenFormDetail }>(`${base}/forms/${id}/members/${userId}`),
    onSuccess: (data) => {
      if (data?.form) queryClient.setQueryData(xenformsKeys.form(id), data.form);
      queryClient.invalidateQueries({ queryKey: xenformsKeys.list() });
    },
  });
}

// ---------- pictures ----------

export async function uploadFormPicture(
  id: string,
  file: File,
  onUploadProgress?: (e: AxiosProgressEvent) => void,
): Promise<{ file_id: string; url: string | null }> {
  const body = new FormData();
  body.append("image", file);
  return api.post(`${base}/forms/${id}/images`, body, { onUploadProgress });
}

export async function discardFormPicture(id: string, fileId: string): Promise<void> {
  await api.delete(`${base}/forms/${id}/images/${fileId}`);
}

export function useFormHeader(id: string) {
  const store = useStoreForm();
  return useMutation({
    mutationFn: async (args: { file: File | null; onUploadProgress?: (e: AxiosProgressEvent) => void }) => {
      if (!args.file) return (await api.delete<{ form: XenFormDetail }>(`${base}/forms/${id}/header`)).form;
      const body = new FormData();
      body.append("image", args.file);
      return (
        await api.put<{ form: XenFormDetail }>(`${base}/forms/${id}/header`, body, {
          onUploadProgress: args.onUploadProgress,
        })
      ).form;
    },
    onSuccess: store,
  });
}

// ---------- responses ----------

const PAGE = 20;

export function useFormResponses(id: string) {
  useSocketInvalidate<{ formId: string }>(
    "xenforms:form_update",
    [xenformsKeys.responses(id)],
    (d) => d?.formId === id,
  );
  return useInfiniteQuery({
    queryKey: xenformsKeys.responses(id),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      api.get<{ responses: FormResponse[]; has_more: boolean; total: number }>(`${base}/forms/${id}/responses`, {
        params: { limit: PAGE, ...(pageParam ? { before: pageParam } : {}) },
      }),
    getNextPageParam: (last) => (last.has_more ? (last.responses.at(-1)?.submitted_at ?? null) : null),
  });
}

export function useFormSummary(id: string) {
  useSocketInvalidate<{ formId: string }>("xenforms:form_update", [xenformsKeys.summary(id)], (d) => d?.formId === id);
  return useQuery({
    queryKey: xenformsKeys.summary(id),
    queryFn: async () => api.get<{ summary: FormSummary; unreleased: number }>(`${base}/forms/${id}/responses/summary`),
  });
}

export function useDeleteFormResponse(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (responseId: string | "all") =>
      api.delete(`${base}/forms/${id}/responses${responseId === "all" ? "" : `/${responseId}`}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: xenformsKeys.form(id) }),
  });
}

export function useReleaseScores(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => api.post<{ released: number }>(`${base}/forms/${id}/responses/release`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: xenformsKeys.form(id) }),
  });
}

/** Downloads every response as a CSV file the browser saves. */
export async function downloadResponsesCsv(id: string, name: string): Promise<void> {
  const res = await apiClient.get(`${base}/forms/${id}/responses/export`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `xenforms-${(name || "form").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------- the public form ----------

export function usePublicForm(token: string | undefined) {
  return useQuery({
    queryKey: xenformsKeys.publicForm(token ?? ""),
    queryFn: async () => (await api.get<{ form: PublicXenForm }>(`${base}/public/${token}`)).form,
    enabled: !!token,
    retry: false,
  });
}

/** A signed-in member opening the link is offered the builder. */
export function useFormLinkAccess(token: string | undefined, signedIn: boolean) {
  return useQuery({
    queryKey: xenformsKeys.sharedLink(token ?? ""),
    queryFn: async () => api.get<{ member: boolean; form_id: string | null }>(`${base}/shared/${token}`),
    enabled: !!token && signedIn,
    retry: false,
  });
}

export function useSubmitForm(token: string) {
  return useMutation({
    mutationFn: async (body: { answers: Answers; website?: string }) =>
      api.post<SubmitResult>(`${base}/public/${token}/responses`, body),
  });
}

export function useOwnResponse(
  token: string | undefined,
  responseId: string | undefined,
  editToken: string | undefined,
) {
  return useQuery({
    queryKey: xenformsKeys.ownResponseWith(token ?? "", responseId ?? "", editToken ?? ""),
    queryFn: async () =>
      api.get<{ answers: Answers; submitted_at: string; can_edit: boolean; result: QuizResult | null }>(
        `${base}/public/${token}/responses/${responseId}`,
        { params: { edit_token: editToken } },
      ),
    enabled: !!token && !!responseId && !!editToken,
    retry: false,
  });
}

export function useEditOwnResponse(token: string, responseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { answers: Answers; edit_token: string }) =>
      api.put<{ result: QuizResult | null }>(`${base}/public/${token}/responses/${responseId}`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: xenformsKeys.ownResponse(token, responseId) }),
  });
}

export function usePublicSummary(token: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: xenformsKeys.publicSummary(token ?? ""),
    queryFn: async () => (await api.get<{ summary: FormSummary }>(`${base}/public/${token}/summary`)).summary,
    enabled: !!token && enabled,
    retry: false,
  });
}
