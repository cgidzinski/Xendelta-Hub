import type { Request, Response } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { XenForm, XenFormResponse, type XenFormDocument } from "../../models/xenForm";
import { optionalAuth } from "../../middleware/auth";
import { AppError } from "../../utils/http";
import { hashToken, randomToken } from "../../utils/tokens";
import { notify } from "../../utils/notificationUtils";
import {
  validate,
  validateParams,
  validateQuery,
  xenFormEditResponseSchema,
  xenFormEditTokenQuerySchema,
  xenFormPublicResponseParamSchema,
  xenFormSubmitSchema,
  xenFormTokenParamSchema,
} from "../../utils/validation";
import { closedReason, formChanged, serializePublicForm } from "../../utils/xenForms";
import { type FormContent, questionsOf } from "@shared/xenforms/form";
import { type Answers, checkSubmission } from "@shared/xenforms/answers";
import { type Grade, correctAnswerText, gradeResponse } from "@shared/xenforms/grading";
import { type ResponseLike, summarize } from "@shared/xenforms/summary";
import { formByToken, handle, maybeCallerId } from "./shared";

// Filling in a form: public, no sign-in needed unless the form asks for it. Registered before the auth middleware.
//
// Submitting is the hub's one anonymous write, so it is limited per visitor (Cloudflare's client address, as for XenLink
// clicks), carries a hidden field bots fill in, and is checked in full here whatever the fill page already checked.

const submitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `${ipKeyGenerator(String(req.headers["cf-connecting-ip"] || req.ip))}:${req.params.token}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: "Too many responses from here. Wait a few minutes and try again." },
});

/** How long after the last one before members hear about new responses again. */
const NOTIFY_EVERY_MS = 60 * 60 * 1000;

/** What the responder may see of their marks: nothing until scores are released, then points and notes. */
function resultFor(form: XenFormDocument, grade: Grade | null, released: boolean) {
  if (!form.quiz?.enabled || !grade || !released) return null;
  const content = form.content as FormContent;
  const showCorrect = form.quiz.show_correct !== false;
  return {
    score: grade.score,
    max: grade.max,
    questions: questionsOf(content)
      .filter((q) => grade.perQuestion[q.id])
      .map((q) => ({
        id: q.id,
        title: q.title,
        ...grade.perQuestion[q.id],
        correct_answer: showCorrect && !grade.perQuestion[q.id].correct ? correctAnswerText(q) : undefined,
      })),
  };
}

async function tellMembers(form: XenFormDocument, respondentId: string | null) {
  formChanged(form);
  const now = Date.now();
  if (form.last_notified_at && now - form.last_notified_at.getTime() < NOTIFY_EVERY_MS) return;
  // Claim the slot first, so two responses arriving together send one notification.
  const claimed = await XenForm.updateOne(
    { _id: form._id, last_notified_at: form.last_notified_at ?? null },
    { $set: { last_notified_at: new Date(now) } },
  );
  if (!claimed.modifiedCount) return;
  const to = form.members.filter((m) => m.role !== "viewer" && m.user_id !== respondentId).map((m) => m.user_id);
  await Promise.all(
    to.map((id) =>
      notify(id, {
        app: "xenforms",
        title: "New response",
        message: `"${form.name}" has a new response.`,
        link: `/internal/xenforms/${form._id}/responses`,
      }).catch(() => {}),
    ),
  );
}

export function registerPublicFormRoutes(app: any) {
  app.get(
    "/api/xenforms/public/:token",
    validateParams(xenFormTokenParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await formByToken(req.params.token);
      res.json({ status: true, data: { form: await serializePublicForm(form) } });
    }),
  );

  app.post(
    "/api/xenforms/public/:token/responses",
    validateParams(xenFormTokenParamSchema),
    submitLimiter,
    optionalAuth,
    validate(xenFormSubmitSchema),
    handle(async (req: Request, res: Response) => {
      const form = await formByToken(req.params.token);
      const body = xenFormSubmitSchema.parse(req.body);
      // A bot filled in the field people never see: thank it and keep nothing.
      if (body.website?.trim()) return res.json({ status: true, message: "Thanks", data: {} });

      const closed = closedReason(form);
      if (closed) throw new AppError(410, closed);
      const uid = maybeCallerId(req);
      if (form.settings?.require_sign_in && !uid) throw new AppError(401, "Sign in to answer this form");

      const content = form.content as FormContent;
      const checked = checkSubmission(content, body.answers as Answers);
      if (!checked.ok) throw new AppError(400, "Some answers need another look", { errors: checked.errors });

      const grade = form.quiz?.enabled ? gradeResponse(content, checked.answers) : null;
      const released = form.quiz?.release !== "later";
      // A private link to come back to: to change the answers when the form allows it, or to see a score released later.
      const wantsLink = !!form.settings?.allow_edit || (!!form.quiz?.enabled && !released);
      const editToken = wantsLink ? randomToken(24) : null;

      let saved;
      try {
        saved = await XenFormResponse.create({
          form_id: form._id,
          form_version: form.version,
          answers: checked.answers,
          respondent_id: form.settings?.require_sign_in ? uid : null,
          once_key: form.settings?.one_per_person && uid ? uid : null,
          edit_token_hash: editToken ? hashToken(editToken) : null,
          score: grade?.score ?? null,
          max_score: grade?.max ?? null,
          released,
        });
      } catch (error) {
        if ((error as { code?: number }).code === 11000) throw new AppError(409, "You've already answered this form");
        throw error;
      }
      const updated = await XenForm.findByIdAndUpdate(
        form._id,
        { $inc: { response_count: 1 }, $set: { last_response_at: new Date() } },
        { new: true },
      ).exec();
      await tellMembers(updated ?? form, uid);

      res.json({
        status: true,
        message: "Thanks",
        data: {
          response_id: String(saved._id),
          edit_token: editToken,
          result: resultFor(form, grade, released),
          confirmation: form.settings?.confirmation || null,
        },
      });
    }),
  );

  /** The responder's own answers (and marks, once released), through the private link they were given. */
  const ownResponse = async (req: Request, token: string) => {
    const form = await formByToken(req.params.token);
    const response = await XenFormResponse.findOne({ _id: req.params.responseId, form_id: form._id }).exec();
    if (!response?.edit_token_hash || response.edit_token_hash !== hashToken(token)) {
      throw new AppError(404, "This link doesn't work anymore");
    }
    return { form, response };
  };

  app.get(
    "/api/xenforms/public/:token/responses/:responseId",
    validateParams(xenFormPublicResponseParamSchema),
    validateQuery(xenFormEditTokenQuerySchema),
    handle(async (req: Request, res: Response) => {
      const { form, response } = await ownResponse(req, String(req.query.edit_token));
      const content = form.content as FormContent;
      const grade = form.quiz?.enabled ? gradeResponse(content, response.answers as Answers) : null;
      res.json({
        status: true,
        data: {
          answers: response.answers,
          submitted_at: response.submitted_at,
          can_edit: !!form.settings?.allow_edit && !closedReason(form),
          result: resultFor(form, grade, response.released),
        },
      });
    }),
  );

  app.put(
    "/api/xenforms/public/:token/responses/:responseId",
    validateParams(xenFormPublicResponseParamSchema),
    validate(xenFormEditResponseSchema),
    handle(async (req: Request, res: Response) => {
      const body = xenFormEditResponseSchema.parse(req.body);
      const { form, response } = await ownResponse(req, body.edit_token);
      if (!form.settings?.allow_edit) throw new AppError(403, "This form doesn't let people change their answers");
      // Changing answers already counted is fine when the form is full; closed or past its date, it is not.
      const closed = closedReason({ settings: form.settings, response_count: 0 });
      if (closed) throw new AppError(410, closed);
      const content = form.content as FormContent;
      const checked = checkSubmission(content, body.answers as Answers);
      if (!checked.ok) throw new AppError(400, "Some answers need another look", { errors: checked.errors });
      const grade = form.quiz?.enabled ? gradeResponse(content, checked.answers) : null;
      response.set("answers", checked.answers);
      response.set({
        form_version: form.version,
        score: grade?.score ?? null,
        max_score: grade?.max ?? null,
        updated_at: new Date(),
      });
      await response.save();
      formChanged(form);
      res.json({ status: true, message: "Saved", data: { result: resultFor(form, grade, response.released) } });
    }),
  );

  app.get(
    "/api/xenforms/public/:token/summary",
    validateParams(xenFormTokenParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await formByToken(req.params.token);
      if (!form.settings?.show_summary) throw new AppError(404, "This form's answers aren't shared");
      const responses = await XenFormResponse.find({ form_id: form._id }, "answers submitted_at")
        .sort({ submitted_at: -1 })
        .limit(5000)
        .lean();
      const summary = summarize(form.content as FormContent, responses as ResponseLike[]);
      res.json({ status: true, data: { summary } });
    }),
  );
}
