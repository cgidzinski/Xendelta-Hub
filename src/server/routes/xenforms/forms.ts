import type { Request, Response } from "express";
import { XenForm, XenFormResponse, type XenFormDocument } from "../../models/xenForm";
import { AppError, callerId } from "../../utils/http";
import { canView } from "../../utils/membership";
import { copyAppFiles, removeAppFiles } from "../../utils/appFiles";
import {
  validate,
  validateParams,
  xenFormCreateSchema,
  xenFormIdParamSchema,
  xenFormTokenParamSchema,
  xenFormUpdateSchema,
} from "../../utils/validation";
import { XENFORMS_SOURCE, formChanged, formsChanged, serializeForm, summarizeForm } from "../../utils/xenForms";
import { type FormContent, type FormItem, imageFileIds } from "@shared/xenforms/form";
import { templateFor } from "@shared/xenforms/templates";
import { formByToken, handle, loadForm } from "./shared";

/** Forms one person may own. Generous; it stops a runaway script, not a person. */
const MAX_OWNED_FORMS = 200;

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function registerFormRoutes(app: any) {
  app.get(
    "/api/xenforms/forms",
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const forms = await XenForm.find({ "members.user_id": uid }, "-content")
        .sort({ updated_at: -1 })
        .limit(500)
        .lean();
      res.json({ status: true, data: { forms: forms.map((f) => summarizeForm(f as never, uid)) } });
    }),
  );

  app.post(
    "/api/xenforms/forms",
    validate(xenFormCreateSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const { template } = xenFormCreateSchema.parse(req.body);
      const owned = await XenForm.countDocuments({ members: { $elemMatch: { user_id: uid, role: "owner" } } });
      if (owned >= MAX_OWNED_FORMS) throw new AppError(400, `${MAX_OWNED_FORMS} forms is the limit`);
      const start = templateFor(template);
      const form = await XenForm.create({
        name: start.title,
        description: start.description,
        content: start.content,
        members: [{ user_id: uid, role: "owner" }],
        quiz: { enabled: start.quiz },
      });
      formsChanged([uid]);
      res.json({ status: true, message: "Form created", data: { form: await serializeForm(form, uid) } });
    }),
  );

  // A member who opens the form's public link is offered the builder too.
  app.get(
    "/api/xenforms/shared/:token",
    validateParams(xenFormTokenParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await formByToken(req.params.token);
      const member = canView(form, callerId(req));
      res.json({ status: true, data: { member, form_id: member ? String(form._id) : null } });
    }),
  );

  app.get(
    "/api/xenforms/forms/:id",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "view");
      res.json({ status: true, data: { form: await serializeForm(form, callerId(req)) } });
    }),
  );

  app.put(
    "/api/xenforms/forms/:id",
    validateParams(xenFormIdParamSchema),
    validate(xenFormUpdateSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "edit");
      const body = xenFormUpdateSchema.parse(req.body);
      let removedPictures: string[] = [];

      if (body.name !== undefined) form.name = body.name.trim() || "Untitled form";
      if (body.description !== undefined) form.description = body.description;
      if (body.content) {
        const uploaded = new Set(form.images.map(String));
        const shown = imageFileIds(body.content);
        if (shown.some((id) => !uploaded.has(id)))
          throw new AppError(400, "A picture in the form wasn't uploaded to it");
        if (!sameJson(form.content, body.content)) {
          // Only pictures this edit took out are deleted: one uploaded a moment ago, and not yet in a saved draft, stays.
          const before = new Set(imageFileIds(form.content as FormContent));
          const after = new Set(shown);
          const header = form.theme?.header_file_id ? String(form.theme.header_file_id) : null;
          removedPictures = [...before].filter((id) => !after.has(id) && id !== header);
          form.set("content", body.content);
          form.version += 1;
        }
      }
      if (body.theme?.accent) form.set("theme.accent", body.theme.accent);
      if (body.settings) {
        const next = { ...(form.toObject().settings ?? {}), ...body.settings };
        // One response per person needs to know who each person is.
        if (body.settings.one_per_person) next.require_sign_in = true;
        if (body.settings.require_sign_in === false) next.one_per_person = false;
        form.set("settings", next);
      }
      if (body.quiz) form.set("quiz", { ...(form.toObject().quiz ?? {}), ...body.quiz });
      form.updated_at = new Date();
      if (removedPictures.length) {
        form.set(
          "images",
          form.images.filter((id) => !removedPictures.includes(String(id))),
        );
      }
      await form.save();
      if (removedPictures.length) await removeAppFiles(removedPictures);

      formChanged(form);
      formsChanged(form.members.map((m) => m.user_id));
      res.json({ status: true, message: "Saved", data: { form: await serializeForm(form, uid) } });
    }),
  );

  app.post(
    "/api/xenforms/forms/:id/duplicate",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const source = await loadForm(req, "edit");
      const owned = await XenForm.countDocuments({ members: { $elemMatch: { user_id: uid, role: "owner" } } });
      if (owned >= MAX_OWNED_FORMS) throw new AppError(400, `${MAX_OWNED_FORMS} forms is the limit`);
      const copy = await XenForm.create({
        name: `Copy of ${source.name}`.slice(0, 300),
        description: source.description,
        content: source.content,
        members: [{ user_id: uid, role: "owner" }],
        theme: { accent: source.theme?.accent },
        settings: { ...source.toObject().settings, accepting: true },
        quiz: source.quiz,
      });
      try {
        await copyPictures(uid, source, copy);
      } catch (error) {
        // Not enough allowance for the pictures: no half-copied form either.
        await removeAppFiles(copy.images);
        await copy.deleteOne();
        throw error;
      }
      formsChanged([uid]);
      res.json({ status: true, message: "Form copied", data: { form: await serializeForm(copy, uid) } });
    }),
  );

  app.delete(
    "/api/xenforms/forms/:id",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "manage");
      const people = form.members.map((m) => m.user_id);
      const pictures = [...form.images, ...(form.theme?.header_file_id ? [form.theme.header_file_id] : [])];
      await XenFormResponse.deleteMany({ form_id: form._id });
      await form.deleteOne();
      await removeAppFiles(pictures);
      formsChanged(people);
      res.json({ status: true, message: "Form deleted" });
    }),
  );
}

/**
 * Gives the copy its own pictures, owned and paid for by whoever made it, and points its image blocks and header at them.
 * One at a time, so each new id is known to belong to its original; a picture that can't be copied is left out.
 */
async function copyPictures(uid: string, from: XenFormDocument, to: XenFormDocument) {
  const header = from.theme?.header_file_id ? String(from.theme.header_file_id) : null;
  const wanted = [...new Set([...imageFileIds(from.content as FormContent), ...(header ? [header] : [])])];
  const mapped = new Map<string, string>();
  for (const id of wanted) {
    const [copied] = await copyAppFiles(uid, { app: XENFORMS_SOURCE, ref: String(to._id) }, [{ fileId: id }]);
    if (copied) {
      mapped.set(id, String(copied._id));
      to.images.push(copied._id);
    }
  }
  const content = from.content as FormContent;
  to.set("content", {
    sections: content.sections.map((s) => ({
      ...s,
      items: s.items.flatMap((i): FormItem[] => {
        if (i.kind !== "image") return [i];
        const next = mapped.get(i.fileId);
        return next ? [{ ...i, fileId: next }] : [];
      }),
    })),
  });
  if (header && mapped.get(header)) to.set("theme.header_file_id", mapped.get(header));
  await to.save();
}
