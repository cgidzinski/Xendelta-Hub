// XenForms server helpers: who may do what, what a form looks like to its editors and to the public, its pictures,
// and who pays for them.

import { Types } from "mongoose";
import { XenForm, type XenFormDocument } from "../models/xenForm";
import { FileRecord } from "../models/fileRecord";
import { User } from "../models/user";
import { SocketManager } from "../infrastructure/SocketManager";
import { registerDriveSource } from "./driveSources";
import { AppError } from "./http";
import { canEdit, canManage, roleOf } from "./membership";
import { removeAppFiles, signedUrlsFor, storeAppFiles, thumbnailUrlsFor, type AppFileInput } from "./appFiles";
import { PUBLIC_USER_FIELDS, cosmeticsOf } from "./publicUser";
import { type FormContent, imageFileIds, publicContent } from "@shared/xenforms/form";

export const XENFORMS_SOURCE = "xenforms";

type FormLike = Pick<XenFormDocument, "members"> & { _id: unknown };

/** The form's one owner. */
export const ownerOf = (form: { members: Array<{ user_id: string; role: string }> }): string | null =>
  form.members.find((m) => m.role === "owner")?.user_id ?? null;

const memberIds = (form: FormLike) => form.members.map((m) => m.user_id);

// A form's pictures are files tagged `space: { app: "xenforms", ref: <form id> }`. They are paid for by the form's owner,
// whoever uploaded them, so a collaborator adding a picture uses the owner's allowance (docs/storage.md).
registerDriveSource(XENFORMS_SOURCE, {
  label: "XenForms",
  verify: async (userId, ref) => {
    if (!Types.ObjectId.isValid(ref)) return false;
    const form = await XenForm.findById(ref, "members").lean();
    return !!form && canEdit(form, userId);
  },
  describe: async (userId, refs) => {
    const valid = refs.filter((r) => Types.ObjectId.isValid(r));
    const forms = await XenForm.find({ _id: { $in: valid }, "members.user_id": userId }, "name").lean();
    const names = new Map(forms.map((f) => [String(f._id), f.name?.trim() || "Untitled form"]));
    return new Map(refs.map((ref) => [ref, names.get(ref) ?? "A form you can't see anymore"]));
  },
  payer: async (ref, userId) => {
    const form = Types.ObjectId.isValid(ref) ? await XenForm.findById(ref, "members").lean() : null;
    return { type: "user", id: (form && ownerOf(form)) || userId };
  },
  // Deleted from the storage viewer: forget the picture, so the form doesn't show a broken image.
  onRemoved: async (ref, fileIds) => {
    if (!Types.ObjectId.isValid(ref)) return;
    const form = await XenForm.findById(ref);
    if (!form) return;
    const gone = new Set(fileIds);
    const content = form.content as FormContent;
    form.set("content", {
      sections: content.sections.map((s) => ({
        ...s,
        items: s.items.filter((i) => i.kind !== "image" || !gone.has(i.fileId)),
      })),
    });
    form.set(
      "images",
      form.images.filter((id) => !gone.has(String(id))),
    );
    if (form.theme?.header_file_id && gone.has(String(form.theme.header_file_id)))
      form.set("theme.header_file_id", undefined);
    await form.save();
    formChanged(form);
  },
});

/**
 * Store pictures for a form. The owner's allowance is checked and charged (the drive source's `payer`); when that is
 * what stops a collaborator, say whose allowance it is rather than "you've used yours".
 */
export async function storeFormImages(uid: string, form: XenFormDocument, files: AppFileInput[]) {
  try {
    return await storeAppFiles(uid, { app: XENFORMS_SOURCE, ref: String(form._id) }, files);
  } catch (error) {
    if (error instanceof AppError && error.status === 402 && ownerOf(form) !== uid) {
      throw new AppError(402, "The form's owner has used their free allowance for pictures this month.");
    }
    throw error;
  }
}

/** A form handed to someone else: its pictures are on the new owner's bill from now on. */
export async function movePicturesToOwner(formId: unknown, ownerId: string): Promise<void> {
  await FileRecord.updateMany(
    { "space.app": XENFORMS_SOURCE, "space.ref": String(formId) },
    { $set: { payer: { type: "user", id: ownerId } } },
  );
}

/** Pictures the form no longer shows (not the header, not in any image block). */
export function unusedPictures(form: Pick<XenFormDocument, "images" | "theme" | "content">): string[] {
  const used = new Set(imageFileIds(form.content as FormContent));
  if (form.theme?.header_file_id) used.add(String(form.theme.header_file_id));
  return form.images.map(String).filter((id) => !used.has(id));
}

/** Drops pictures nobody uses any more, from the form and from storage. Call after a save that may have removed some. */
export async function pruneUnusedPictures(form: XenFormDocument): Promise<void> {
  const unused = unusedPictures(form);
  if (!unused.length) return;
  form.set(
    "images",
    form.images.filter((id) => !unused.includes(String(id))),
  );
  await form.save();
  await removeAppFiles(unused);
}

export type PictureUrls = Record<string, { url: string; thumbUrl: string | null }>;

/** Signed links (an hour) for every picture the form shows. */
export async function pictureUrls(form: Pick<XenFormDocument, "images" | "theme" | "content">): Promise<PictureUrls> {
  const ids = [...imageFileIds(form.content as FormContent)];
  if (form.theme?.header_file_id) ids.push(String(form.theme.header_file_id));
  const [urls, thumbs] = await Promise.all([signedUrlsFor(ids, 60), thumbnailUrlsFor(ids)]);
  const out: PictureUrls = {};
  for (const id of ids) {
    const url = urls.get(id);
    if (url) out[id] = { url, thumbUrl: thumbs.get(id) ?? null };
  }
  return out;
}

type FormRecord = Pick<
  XenFormDocument,
  "name" | "description" | "settings" | "response_count" | "last_response_at" | "share" | "theme"
> & { _id: unknown };

/** Why the form takes no answers right now, in words for the person filling it in, or null when it is open. */
export function closedReason(form: Pick<FormRecord, "settings" | "response_count">, now = new Date()): string | null {
  const s = form.settings;
  if (!s?.accepting) return "This form is no longer accepting responses.";
  if (s.close_at && s.close_at.getTime() <= now.getTime()) return "This form closed.";
  if (s.max_responses && form.response_count >= s.max_responses) return "This form has all the responses it needs.";
  return null;
}

/** A row in the forms list. */
export function summarizeForm(form: FormRecord & { members: FormLike["members"] }, uid: string) {
  return {
    _id: String(form._id),
    name: form.name,
    accent: form.theme?.accent ?? "#3987e5",
    my_role: roleOf(form, uid),
    response_count: form.response_count,
    last_response_at: form.last_response_at,
    shared: !!form.share?.enabled,
    closed: !!closedReason(form),
    close_at: form.settings?.close_at ?? null,
  };
}

async function people(ids: string[]) {
  const users = ids.length ? await User.find({ _id: { $in: ids } }, PUBLIC_USER_FIELDS).lean() : [];
  return new Map(users.map((u: any) => [String(u._id), u]));
}

/** The whole form, for its members. Only the owner sees the link's token. */
export async function serializeForm(form: XenFormDocument, uid: string) {
  const users = await people(memberIds(form));
  const owner = canManage(form, uid);
  return {
    _id: String(form._id),
    name: form.name,
    description: form.description,
    content: form.content as FormContent,
    version: form.version,
    theme: {
      accent: form.theme?.accent ?? "#3987e5",
      header_file_id: form.theme?.header_file_id ? String(form.theme.header_file_id) : null,
    },
    settings: form.settings,
    quiz: form.quiz,
    my_role: roleOf(form, uid),
    response_count: form.response_count,
    last_response_at: form.last_response_at,
    closed_reason: closedReason(form),
    pictures: await pictureUrls(form),
    members: form.members.map((m) => ({
      user_id: m.user_id,
      role: m.role,
      username: users.get(m.user_id)?.username ?? "Unknown",
      avatar: users.get(m.user_id)?.avatar ?? null,
      cosmetics: cosmeticsOf(users.get(m.user_id)),
    })),
    share: {
      enabled: !!form.share?.enabled,
      token: (owner || canEdit(form, uid)) && form.share?.enabled ? (form.share.token ?? null) : null,
    },
  };
}

/** The form as anyone with the link sees it: the questions without the answer key, and nothing about its people. */
export async function serializePublicForm(form: XenFormDocument) {
  return {
    name: form.name,
    description: form.description,
    content: publicContent(form.content as FormContent),
    theme: {
      accent: form.theme?.accent ?? "#3987e5",
      header_file_id: form.theme?.header_file_id ? String(form.theme.header_file_id) : null,
    },
    pictures: await pictureUrls(form),
    settings: {
      require_sign_in: !!form.settings?.require_sign_in,
      one_per_person: !!form.settings?.one_per_person,
      allow_edit: !!form.settings?.allow_edit,
      show_summary: !!form.settings?.show_summary,
      show_progress: form.settings?.show_progress !== false,
    },
    quiz: { enabled: !!form.quiz?.enabled, release: form.quiz?.release ?? "immediately" },
    closed_reason: closedReason(form),
  };
}

/** Tell the form's people that it, or its responses, changed. */
export function formChanged(form: FormLike) {
  SocketManager.getInstance().notifyXenFormUpdate(String(form._id), memberIds(form));
}

/** Tell these people their list of forms changed. */
export function formsChanged(userIds: Iterable<string>) {
  SocketManager.getInstance().notifyXenFormsUpdated([...new Set(userIds)]);
}
