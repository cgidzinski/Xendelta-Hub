import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { memberFields, memberSchema } from "../utils/membership";
import { softDeleteFields, softDeletePlugin } from "../utils/softDelete";
import {
  MAX_BODY,
  MAX_CHECKLIST_TEXT,
  MAX_TITLE,
  MAX_URL_LENGTH,
  NOTE_COLORS,
  NOTE_TYPES,
} from "../../shared/xennote/notes";

// Notebooks group pages. Loose notes have an owner and can be shared directly.
export const xenNoteShareMemberSchema = new Schema(
  {
    ...memberFields,
    added_by: { type: String },
    seen_at: { type: Date },
  },
  { _id: false },
);

const notebookSchema = new Schema({
  name: { type: String, required: true, maxlength: 60 },
  color: { type: String, enum: NOTE_COLORS, default: "default" },
  members: { type: [xenNoteShareMemberSchema], default: [] },
  share: {
    enabled: { type: Boolean, default: false },
    token: { type: String, default: undefined },
  },
  content_updated_at: { type: Date },
  journal_template_id: { type: Schema.Types.ObjectId, default: null },
  created_at: { type: Date, default: Date.now },
});

notebookSchema.index({ "members.user_id": 1 });
notebookSchema.index({ "share.token": 1 }, { unique: true, sparse: true });

const checklistItemSchema = new Schema(
  {
    text: { type: String, default: "", maxlength: MAX_CHECKLIST_TEXT },
    done: { type: Boolean, default: false },
  },
  { _id: true },
);

// A reminder is personal: anyone who can see a note can set one for themselves, and only they are told. One per person
// per note. `notified_at` is stamped when it has been sent, so a reminder goes out once.
export const reminderSchema = new Schema(
  {
    user_id: { type: String, required: true },
    at: { type: Date, required: true },
    notified_at: { type: Date, default: null },
  },
  { _id: false },
);

const noteSchema = new Schema({
  owner_id: { type: String, required: true },
  type: { type: String, enum: NOTE_TYPES, default: "text" },
  title: { type: String, default: "", maxlength: MAX_TITLE },
  body: { type: String, default: "", maxlength: MAX_BODY },
  checklist: { type: [checklistItemSchema], default: [] },
  // Each photo is a XenDriveFile owned by whoever uploaded it (source `xennote`, ref = this note); clients get
  // short-lived signed URLs. `gcs_path` is a photo from before that; the migration fills `file_id` and it goes away.
  images: {
    type: [
      {
        file_id: { type: Schema.Types.ObjectId, ref: "XenDriveFile" },
        uploaded_by: { type: String },
        gcs_path: { type: String },
      },
    ],
    default: [],
  },
  link: {
    url: { type: String, default: "", maxlength: MAX_URL_LENGTH },
    title: { type: String, default: "", maxlength: MAX_TITLE },
    description: { type: String, default: "", maxlength: 1000 },
  },
  color: { type: String, enum: NOTE_COLORS, default: "default" },
  reminders: { type: [reminderSchema], default: [] },
  pinned: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  labels: { type: [String], default: [] },
  // People the note is shared with directly as viewers or editors.
  members: { type: [memberSchema], default: [] },
  share: {
    enabled: { type: Boolean, default: false },
    token: { type: String, default: undefined },
  },
  // Where a note was made from, when another app made it: a shopping list from a XenKitchen meal plan (`from` and `to`
  // are the days it covers). Only used to link back.
  source: {
    type: {
      _id: false,
      app: { type: String },
      book_id: { type: String },
      from: { type: String },
      to: { type: String },
    },
    default: undefined,
  },
  updated_by: { type: String, default: null },
  ...softDeleteFields,
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

noteSchema.index({ owner_id: 1 });
noteSchema.index({ "members.user_id": 1 });
noteSchema.index({ "share.token": 1 }, { unique: true, sparse: true });
// The reminder job: notes with a reminder that has come due.
noteSchema.index({ "reminders.at": 1 });

// Deleting a note moves it to the Trash for 30 days (utils/softDelete.ts).
noteSchema.plugin(softDeletePlugin);

noteSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

// A note's earlier content, kept so a change can be looked at and undone (utils/xenNoteVersions.ts). One row is how the
// note stood at `at` (when it was last saved before the edit that replaced it), written by `by`. `captured_at` is when
// the row was made, and rows go away a year later (or with their note).
const noteVersionSchema = new Schema({
  note_id: { type: Schema.Types.ObjectId, required: true, index: true },
  at: { type: Date, required: true },
  by: { type: String, default: null },
  type: { type: String, enum: NOTE_TYPES, default: "text" },
  title: { type: String, default: "" },
  body: { type: String, default: "" },
  checklist: { type: [checklistItemSchema], default: [] },
  link: {
    url: { type: String, default: "" },
    title: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  captured_at: { type: Date, default: Date.now, expires: 365 * 86_400 },
});
noteVersionSchema.index({ note_id: 1, captured_at: -1 });

export type XenNotebookAttrs = InferSchemaType<typeof notebookSchema>;
export type XenNoteAttrs = InferSchemaType<typeof noteSchema>;
export const XenNotebook = mongoose.model("XenNotebook", notebookSchema);
export const XenNote = mongoose.model("XenNote", noteSchema);
export const XenNoteVersion = mongoose.model("XenNoteVersion", noteVersionSchema);
