import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { memberSchema } from "../utils/membership";

// A XenForms form. Its questions (`content`) are one JSON value validated by `formContentSchema` (src/shared/xenforms)
// on every save: the shape is a nested union of question types, and the zod schema is the one definition of it, so it
// is not mirrored here. Replace it with `form.set("content", value)`.
const formSchema = new Schema({
  // `name` (not `title`) so the form is a shared space like the others (social/spaces.ts reads `name`).
  name: { type: String, default: "Untitled form", maxlength: 300 },
  description: { type: String, default: "", maxlength: 2000 },
  members: { type: [memberSchema], default: [] },
  content: { type: Schema.Types.Mixed, required: true },
  // Bumped when the questions change, and stored on each response, so old answers can be told apart.
  version: { type: Number, default: 1 },
  theme: {
    accent: { type: String, default: "#3987e5", maxlength: 9 },
    // The header picture: a file uploaded to this form (source `xenforms`, ref = this form).
    header_file_id: { type: Schema.Types.ObjectId, default: undefined },
  },
  // Every picture uploaded to the form (header and image blocks). A block may only name one of these, and a picture
  // no block or header uses any more is deleted on save.
  images: { type: [Schema.Types.ObjectId], default: [] },
  settings: {
    accepting: { type: Boolean, default: true },
    close_at: { type: Date, default: null },
    max_responses: { type: Number, default: null, min: 1, max: 100_000 },
    require_sign_in: { type: Boolean, default: false },
    one_per_person: { type: Boolean, default: false },
    allow_edit: { type: Boolean, default: false },
    show_summary: { type: Boolean, default: false },
    show_progress: { type: Boolean, default: true },
    confirmation: { type: String, default: "", maxlength: 500 },
  },
  quiz: {
    enabled: { type: Boolean, default: false },
    // "immediately": people see their score when they submit; "later": the owner releases scores.
    release: { type: String, enum: ["immediately", "later"], default: "immediately" },
    show_correct: { type: Boolean, default: true },
  },
  share: {
    enabled: { type: Boolean, default: false },
    token: { type: String, default: undefined },
  },
  response_count: { type: Number, default: 0 },
  last_response_at: { type: Date, default: null },
  // When members were last told about new responses, so a busy form sends one notification an hour, not one each.
  last_notified_at: { type: Date, default: null },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

formSchema.index({ "members.user_id": 1 });
formSchema.index({ "share.token": 1 }, { unique: true, sparse: true });

export type XenFormAttrs = InferSchemaType<typeof formSchema>;
export type XenFormDocument = HydratedDocument<XenFormAttrs>;
export const XenForm = mongoose.model("XenForm", formSchema);

// One person's answers to a form. Kept apart from the form: a popular form can collect far more than fits in one document.
const responseSchema = new Schema({
  form_id: { type: Schema.Types.ObjectId, ref: "XenForm", required: true },
  form_version: { type: Number, default: 1 },
  answers: { type: Schema.Types.Mixed, default: {} },
  // Set when the form asks people to sign in.
  respondent_id: { type: String, default: null },
  // The respondent again, but only while the form allows one response per person: the unique index below enforces it.
  once_key: { type: String, default: null },
  // A private link lets the responder change their answers (when the form allows it); only its hash is kept.
  edit_token_hash: { type: String, default: null },
  score: { type: Number, default: null },
  max_score: { type: Number, default: null },
  // Quiz forms that release scores later: whether this person's score has been released to them.
  released: { type: Boolean, default: false },
  submitted_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

responseSchema.index({ form_id: 1, submitted_at: -1 });
responseSchema.index({ form_id: 1, respondent_id: 1 });
// "One response per person": a second submission by the same person fails on this index.
responseSchema.index(
  { form_id: 1, once_key: 1 },
  { unique: true, partialFilterExpression: { once_key: { $type: "string" } } },
);
responseSchema.index({ form_id: 1, released: 1 });

export type XenFormResponseAttrs = InferSchemaType<typeof responseSchema>;
export const XenFormResponse = mongoose.model("XenFormResponse", responseSchema);
