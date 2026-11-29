import { XenForm, XenFormResponse } from "../../models/xenForm";
import type { AttentionProvider } from "./types";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Quiz scores held back until someone releases them, on forms the person can release them for. */
export const formsProvider: AttentionProvider = {
  key: "xenforms",
  async fetch(userId) {
    const forms = await XenForm.find(
      {
        members: { $elemMatch: { user_id: userId, role: { $in: ["owner", "editor"] } } },
        "quiz.enabled": true,
        "quiz.release": "later",
      },
      "name",
    )
      .limit(100)
      .lean();
    if (!forms.length) return [];
    const waiting = await XenFormResponse.aggregate<{ _id: unknown; count: number }>([
      { $match: { form_id: { $in: forms.map((f) => f._id) }, released: false } },
      { $group: { _id: "$form_id", count: { $sum: 1 } } },
    ]);
    if (!waiting.length) return [];
    const count = waiting.reduce((sum, w) => sum + w.count, 0);
    const names = new Map(forms.map((f) => [String(f._id), f.name]));
    const only = waiting.length === 1 ? String(waiting[0]._id) : null;
    return [
      {
        key: "xenforms:unreleased",
        app: "xenforms",
        severity: "info" as const,
        title: `${plural(count, "quiz score", "quiz scores")} waiting to be released`,
        subtitle: waiting
          .slice(0, 2)
          .map((w) => names.get(String(w._id)))
          .join(", "),
        link: only ? `/internal/xenforms/${only}/responses` : "/internal/xenforms",
        count,
      },
    ];
  },
};
