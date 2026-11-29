import { z } from "zod";
import { objectIdSchema } from "./core";
import { FORM_ACCENTS, formContentSchema } from "@shared/xenforms/form";
import { answersSchema } from "@shared/xenforms/answers";
import { TEMPLATE_KEYS } from "@shared/xenforms/templates";

// XenForms requests. The form's questions are checked by the shared `formContentSchema`, the same one the builder uses.

export const xenFormIdParamSchema = z.object({ id: objectIdSchema });
export const xenFormMemberParamSchema = z.object({ id: objectIdSchema, userId: objectIdSchema });
export const xenFormResponseParamSchema = z.object({ id: objectIdSchema, responseId: objectIdSchema });
export const xenFormImageParamSchema = z.object({ id: objectIdSchema, fileId: objectIdSchema });
export const xenFormTokenParamSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{22}$/) });
export const xenFormPublicResponseParamSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  responseId: objectIdSchema,
});

export const xenFormCreateSchema = z.object({ template: z.enum(TEMPLATE_KEYS).default("blank") });

export const xenFormUpdateSchema = z
  .object({
    name: z.string().trim().max(300),
    description: z.string().max(2000),
    content: formContentSchema,
    theme: z.object({ accent: z.enum(FORM_ACCENTS) }).partial(),
    settings: z
      .object({
        accepting: z.boolean(),
        close_at: z.coerce.date().nullable(),
        max_responses: z.number().int().min(1).max(100_000).nullable(),
        require_sign_in: z.boolean(),
        one_per_person: z.boolean(),
        allow_edit: z.boolean(),
        show_summary: z.boolean(),
        show_progress: z.boolean(),
        confirmation: z.string().max(500),
      })
      .partial(),
    quiz: z
      .object({ enabled: z.boolean(), release: z.enum(["immediately", "later"]), show_correct: z.boolean() })
      .partial(),
  })
  .partial();

export const xenFormAddMembersSchema = z.object({
  userIds: z.array(objectIdSchema).min(1).max(20),
  role: z.enum(["editor", "viewer"]).default("editor"),
});
export const xenFormMemberRoleSchema = z.object({ role: z.enum(["owner", "editor", "viewer"]) });

/** A submission. `website` is a field people never see: a bot that fills it in is turned away. */
export const xenFormSubmitSchema = z.object({ answers: answersSchema, website: z.string().max(200).optional() });
export const xenFormEditResponseSchema = z.object({ answers: answersSchema, edit_token: z.string().min(20).max(64) });
export const xenFormEditTokenQuerySchema = z.object({ edit_token: z.string().min(20).max(64) });

export const xenFormResponsesQuerySchema = z.object({
  before: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export const xenFormCsvQuerySchema = z.object({ format: z.literal("csv").optional() });
