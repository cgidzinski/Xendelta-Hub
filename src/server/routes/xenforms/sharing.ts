import type { Request, Response } from "express";
import { User } from "../../models/user";
import { AppError, callerId } from "../../utils/http";
import { changeRole, removeMember } from "../../utils/membership";
import { notify } from "../../utils/notificationUtils";
import { randomToken } from "../../utils/tokens";
import { addRefused } from "../../social/policy";
import {
  validate,
  validateParams,
  xenFormAddMembersSchema,
  xenFormIdParamSchema,
  xenFormMemberParamSchema,
  xenFormMemberRoleSchema,
} from "../../utils/validation";
import { formChanged, formsChanged, movePicturesToOwner, ownerOf, serializeForm } from "../../utils/xenForms";
import { callerName, handle, loadForm } from "./shared";

const MAX_MEMBERS = 50;

export function registerFormSharingRoutes(app: any) {
  // The public link. Editors may turn it on and copy it (sharing the form is the point of making it); only the owner can
  // replace it, which breaks the old link for everyone who has it.
  const share = (action: "enable" | "disable" | "rotate") =>
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, action === "rotate" ? "manage" : "edit");
      if (action === "rotate" || !form.share?.token)
        form.set("share", { enabled: action !== "disable", token: randomToken(16) });
      else form.set("share.enabled", action === "enable");
      await form.save();
      formChanged(form);
      formsChanged(form.members.map((m) => m.user_id));
      res.json({ status: true, message: "Saved", data: { form: await serializeForm(form, callerId(req)) } });
    });
  app.post("/api/xenforms/forms/:id/share", validateParams(xenFormIdParamSchema), share("enable"));
  app.post("/api/xenforms/forms/:id/share/rotate", validateParams(xenFormIdParamSchema), share("rotate"));
  app.delete("/api/xenforms/forms/:id/share", validateParams(xenFormIdParamSchema), share("disable"));

  app.post(
    "/api/xenforms/forms/:id/members",
    validateParams(xenFormIdParamSchema),
    validate(xenFormAddMembersSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "manage");
      const { userIds, role } = xenFormAddMembersSchema.parse(req.body);
      if (await addRefused(res, uid, userIds)) return;
      const found = await User.find({ _id: { $in: userIds } }, "_id").lean();
      const existing = new Set(form.members.map((m) => m.user_id));
      const added = found.map((u) => String(u._id)).filter((id) => !existing.has(id));
      if (form.members.length + added.length > MAX_MEMBERS)
        throw new AppError(400, `${MAX_MEMBERS} people per form is the limit`);
      added.forEach((id) => form.members.push({ user_id: id, role, added_at: new Date() }));
      await form.save();
      formChanged(form);
      formsChanged(form.members.map((m) => m.user_id));
      await Promise.all(
        added.map((id) =>
          notify(id, {
            app: "xenforms",
            title: "Form shared with you",
            message: `${callerName(req)} added you to "${form.name}" ${role === "viewer" ? "to see its answers" : "as an editor"}.`,
            link: `/internal/xenforms/${form._id}`,
          }).catch(() => {}),
        ),
      );
      res.json({
        status: true,
        message: added.length ? `Added ${added.length}` : "Already added",
        data: { form: await serializeForm(form, uid) },
      });
    }),
  );

  app.put(
    "/api/xenforms/forms/:id/members/:userId",
    validateParams(xenFormMemberParamSchema),
    validate(xenFormMemberRoleSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "view");
      const { role } = xenFormMemberRoleSchema.parse(req.body);
      const result = changeRole(form.toObject(), uid, String(req.params.userId), role);
      if (!result.ok) throw new AppError(result.code, result.message);
      form.set("members", result.members);
      await form.save();
      // Handed over: the pictures go on the new owner's bill, like everything uploaded from now on.
      const owner = ownerOf(form);
      if (role === "owner" && owner) await movePicturesToOwner(form._id, owner);
      formChanged(form);
      formsChanged(form.members.map((m) => m.user_id));
      res.json({ status: true, message: "Saved", data: { form: await serializeForm(form, uid) } });
    }),
  );

  app.delete(
    "/api/xenforms/forms/:id/members/:userId",
    validateParams(xenFormMemberParamSchema),
    handle(async (req: Request, res: Response) => {
      const uid = callerId(req);
      const form = await loadForm(req, "view");
      const target = String(req.params.userId);
      const result = removeMember(form.toObject(), uid, target);
      if (!result.ok) throw new AppError(result.code, result.message);
      form.set("members", result.members);
      await form.save();
      formChanged(form);
      formsChanged([...form.members.map((m) => m.user_id), target]);
      res.json({
        status: true,
        message: target === uid ? "You left the form" : "Removed",
        data: target === uid ? {} : { form: await serializeForm(form, uid) },
      });
    }),
  );
}
