import type { Request, Response } from "express";
import { XenForm, type XenFormDocument } from "../../models/xenForm";
import { AppError, callerId } from "../../utils/http";
import { canEdit, canManage, canView } from "../../utils/membership";
import type { AuthenticatedRequest } from "../../types/AuthenticatedRequest";

// Helpers used by more than one XenForms section.

export type Need = "view" | "edit" | "manage";

// Express 5 forwards a rejected promise to the global errorHandler, which answers an AppError as { status: false, message }.
export const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => fn;

/** The signed-in person's id, or null on a public route used without signing in. */
export const maybeCallerId = (req: Request): string | null => {
  const id = (req as AuthenticatedRequest).user?._id;
  return id ? String(id) : null;
};

export const callerName = (req: Request) => (req as AuthenticatedRequest).user?.username ?? "Someone";

const DENIAL: Record<Need, string> = {
  view: "You can't see this form",
  edit: "Only the form's owner and editors can change it",
  manage: "Only the form's owner can do that",
};

/** Loads a form and checks the caller's role: a 404 for people who aren't in it (so ids can't be probed), else a 403. */
export async function loadForm(req: Request, need: Need): Promise<XenFormDocument> {
  const uid = callerId(req);
  const form = await XenForm.findById(req.params.id).exec();
  if (!form || !canView(form, uid)) throw new AppError(404, "Form not found");
  const ok = need === "view" || (need === "edit" ? canEdit(form, uid) : canManage(form, uid));
  if (!ok) throw new AppError(403, DENIAL[need]);
  return form;
}

/** A form by its public link, while the link is on. */
export async function formByToken(token: unknown): Promise<XenFormDocument> {
  const form = await XenForm.findOne({ "share.token": String(token), "share.enabled": true }).exec();
  if (!form) throw new AppError(404, "This link doesn't work anymore");
  return form;
}
