import type { Request, Response } from "express";
import { XenForm, XenFormResponse } from "../../models/xenForm";
import { User } from "../../models/user";
import { csvLine } from "../../utils/csvWriter";
import {
  validateParams,
  validateQuery,
  xenFormIdParamSchema,
  xenFormResponseParamSchema,
  xenFormResponsesQuerySchema,
} from "../../utils/validation";
import { AppError } from "../../utils/http";
import { formChanged } from "../../utils/xenForms";
import type { FormContent } from "@shared/xenforms/form";
import { type ResponseLike, csvTable, summarize } from "@shared/xenforms/summary";
import { handle, loadForm } from "./shared";

// The Responses tab. Every member can read; owners and editors delete and release scores.

/** The most responses a summary or a download covers. A form with more still keeps them all. */
const MAX_READ = 10_000;

async function respondentNames(ids: Array<string | null | undefined>): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  const users = unique.length ? await User.find({ _id: { $in: unique } }, "username").lean() : [];
  return new Map(users.map((u) => [String(u._id), u.username as string]));
}

export function registerFormResponseRoutes(app: any) {
  // Literal paths before /responses/:responseId.
  app.get(
    "/api/xenforms/forms/:id/responses/summary",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "view");
      const responses = await XenFormResponse.find({ form_id: form._id }, "answers submitted_at score max_score")
        .sort({ submitted_at: -1 })
        .limit(MAX_READ)
        .lean();
      const unreleased = form.quiz?.enabled
        ? await XenFormResponse.countDocuments({ form_id: form._id, released: false })
        : 0;
      res.json({
        status: true,
        data: {
          summary: summarize(form.content as FormContent, responses as ResponseLike[], !!form.quiz?.enabled),
          unreleased,
        },
      });
    }),
  );

  app.get(
    "/api/xenforms/forms/:id/responses/export",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "view");
      const responses = await XenFormResponse.find({ form_id: form._id })
        .sort({ submitted_at: 1 })
        .limit(MAX_READ)
        .lean();
      const names = await respondentNames(responses.map((r) => r.respondent_id));
      const rows = csvTable(
        form.content as FormContent,
        responses.map((r) => ({
          ...r,
          respondent: r.respondent_id ? (names.get(r.respondent_id) ?? "") : "",
        })) as ResponseLike[],
        !!form.quiz?.enabled,
      );
      const safeName = (form.name || "form").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="xenforms-${safeName}-${new Date().toISOString().slice(0, 10)}.csv"`,
      );
      for (const row of rows) res.write(csvLine(row));
      res.end();
    }),
  );

  // Quiz scores held back until the owner is ready: release them all at once.
  app.post(
    "/api/xenforms/forms/:id/responses/release",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "edit");
      if (!form.quiz?.enabled) throw new AppError(400, "This form isn't a quiz");
      const result = await XenFormResponse.updateMany(
        { form_id: form._id, released: false },
        { $set: { released: true } },
      );
      formChanged(form);
      res.json({ status: true, message: `Released ${result.modifiedCount}`, data: { released: result.modifiedCount } });
    }),
  );

  app.get(
    "/api/xenforms/forms/:id/responses",
    validateParams(xenFormIdParamSchema),
    validateQuery(xenFormResponsesQuerySchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "view");
      const q = xenFormResponsesQuerySchema.parse(req.query);
      const limit = q.limit ?? 50;
      const responses = await XenFormResponse.find({
        form_id: form._id,
        ...(q.before ? { submitted_at: { $lt: q.before } } : {}),
      })
        .sort({ submitted_at: -1 })
        .limit(limit + 1)
        .lean();
      const page = responses.slice(0, limit);
      const names = await respondentNames(page.map((r) => r.respondent_id));
      res.json({
        status: true,
        data: {
          responses: page.map((r) => ({
            _id: String(r._id),
            answers: r.answers,
            submitted_at: r.submitted_at,
            updated_at: r.updated_at,
            score: r.score,
            max_score: r.max_score,
            released: r.released,
            respondent: r.respondent_id ? (names.get(r.respondent_id) ?? "Someone who left") : null,
          })),
          has_more: responses.length > limit,
          total: form.response_count,
        },
      });
    }),
  );

  app.delete(
    "/api/xenforms/forms/:id/responses/:responseId",
    validateParams(xenFormResponseParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "edit");
      const gone = await XenFormResponse.deleteOne({ _id: req.params.responseId, form_id: form._id });
      if (!gone.deletedCount) throw new AppError(404, "Response not found");
      await XenForm.updateOne({ _id: form._id, response_count: { $gt: 0 } }, { $inc: { response_count: -1 } });
      formChanged(form);
      res.json({ status: true, message: "Response deleted" });
    }),
  );

  app.delete(
    "/api/xenforms/forms/:id/responses",
    validateParams(xenFormIdParamSchema),
    handle(async (req: Request, res: Response) => {
      const form = await loadForm(req, "edit");
      const gone = await XenFormResponse.deleteMany({ form_id: form._id });
      await XenForm.updateOne({ _id: form._id }, { $set: { response_count: 0, last_response_at: null } });
      formChanged(form);
      res.json({ status: true, message: `Deleted ${gone.deletedCount}` });
    }),
  );
}
