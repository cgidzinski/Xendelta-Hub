import { z } from "zod";
import { LIMITS, type FormContent, type GoTo, type Question, isChoice, isGrid, questionsOf } from "./form";

// What a responder sends, and the checks both the fill page (to show errors as you go) and the server (to decide)
// run on it.

/** Choice questions: the picked option ids (one at most for multiple choice and dropdown) and any "Other" text. */
export const choiceAnswerSchema = z.object({
  ids: z.array(z.string().max(24)).max(LIMITS.options),
  other: z.string().max(LIMITS.label).optional(),
});
/** Grids: row id → the picked column ids (one at most per row for a multiple-choice grid). */
export const gridAnswerSchema = z.record(z.string().max(24), z.array(z.string().max(24)).max(LIMITS.gridLines));

export const answerSchema = z.union([
  z.string().max(LIMITS.textAnswer),
  z.number(),
  choiceAnswerSchema,
  gridAnswerSchema,
]);
export type ChoiceAnswer = z.infer<typeof choiceAnswerSchema>;
export type GridAnswer = z.infer<typeof gridAnswerSchema>;
export type Answer = z.infer<typeof answerSchema>;

export const answersSchema = z.record(z.string().max(24), answerSchema);
export type Answers = Record<string, Answer>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_LIKE = /^https?:\/\/\S+\.\S+$/i;

function validDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Whether a question has been answered at all (an empty string or an empty choice is no answer). */
export function isAnswered(q: Question, a: Answer | undefined): boolean {
  if (a === undefined || a === null) return false;
  if (typeof a === "string") return a.trim().length > 0;
  if (typeof a === "number") return true;
  if (isChoice(q)) {
    const c = a as ChoiceAnswer;
    return (c.ids?.length ?? 0) > 0 || !!c.other?.trim();
  }
  if (isGrid(q)) return Object.values(a as GridAnswer).some((cols) => cols.length > 0);
  return false;
}

/** Why one answer is not acceptable, in words for the responder, or null when it is fine. */
export function answerError(q: Question, a: Answer | undefined): string | null {
  const answered = isAnswered(q, a);
  if (!answered) return q.required ? "This question is required" : null;
  switch (q.type) {
    case "short":
    case "paragraph": {
      if (typeof a !== "string") return "Type an answer";
      const v = a.trim();
      if (q.type === "short") {
        if (q.rule === "email" && !EMAIL.test(v)) return "Enter an email address, like name@example.com";
        if (q.rule === "number" && !Number.isFinite(Number(v))) return "Enter a number";
        if (q.rule === "url" && !URL_LIKE.test(v)) return "Enter a link that starts with https://";
      }
      return null;
    }
    case "multiple_choice":
    case "dropdown":
    case "checkboxes": {
      if (typeof a !== "object" || Array.isArray(a) || !("ids" in a)) return "Choose an option";
      const c = a as ChoiceAnswer;
      const known = new Set(q.options.map((o) => o.id));
      if (c.ids.some((id) => !known.has(id))) return "That option is no longer available";
      if (new Set(c.ids).size !== c.ids.length) return "Choose each option once";
      const allowsOther = q.type !== "dropdown" && q.other;
      if (c.other?.trim() && !allowsOther) return "Choose one of the options";
      const picks = c.ids.length + (c.other?.trim() ? 1 : 0);
      if (q.type !== "checkboxes" && picks > 1) return "Choose one option";
      return null;
    }
    case "linear_scale":
      if (typeof a !== "number" || !Number.isInteger(a) || a < q.min || a > q.max) {
        return `Choose a number from ${q.min} to ${q.max}`;
      }
      return null;
    case "rating":
      if (typeof a !== "number" || !Number.isInteger(a) || a < 1 || a > q.stars) return `Choose 1 to ${q.stars} stars`;
      return null;
    case "date":
      return typeof a === "string" && validDate(a.trim()) ? null : "Enter a valid date";
    case "time":
      return typeof a === "string" && TIME.test(a.trim()) ? null : "Enter a time, like 14:30";
    case "mc_grid":
    case "checkbox_grid": {
      if (typeof a !== "object" || Array.isArray(a) || "ids" in a) return "Choose from the grid";
      const g = a as GridAnswer;
      const rows = new Set(q.rows.map((r) => r.id));
      const cols = new Set(q.columns.map((c) => c.id));
      for (const [row, picked] of Object.entries(g)) {
        if (!rows.has(row) || picked.some((c) => !cols.has(c))) return "That choice is no longer available";
        if (q.type === "mc_grid" && picked.length > 1) return "Choose one in each row";
      }
      if (q.required && q.rows.some((r) => !(g[r.id]?.length > 0))) return "Answer every row";
      return null;
    }
  }
}

/** The section a responder goes to after `sectionIndex`, or "submit". */
export function nextSection(content: FormContent, sectionIndex: number, answers: Answers): number | "submit" {
  const section = content.sections[sectionIndex];
  let goTo: GoTo = section.next;
  // An answer that sends people somewhere wins over the section's own setting; the last such question decides.
  for (const item of section.items) {
    if (item.kind !== "question" || (item.type !== "multiple_choice" && item.type !== "dropdown")) continue;
    const a = answers[item.id] as ChoiceAnswer | undefined;
    const picked = a?.ids?.[0] && item.options.find((o) => o.id === a.ids[0]);
    if (picked && picked.goTo) goTo = picked.goTo;
  }
  if (goTo === "submit") return "submit";
  if (goTo === "next") return sectionIndex + 1 < content.sections.length ? sectionIndex + 1 : "submit";
  const target = content.sections.findIndex((s) => s.id === goTo);
  return target >= 0 ? target : "submit";
}

/** The sections a responder passes through, in order, given their answers. A loop ends where it repeats. */
export function visitedSections(content: FormContent, answers: Answers): number[] {
  const seen: number[] = [];
  let at: number | "submit" = 0;
  while (at !== "submit" && !seen.includes(at)) {
    seen.push(at);
    at = nextSection(content, at, answers);
  }
  return seen;
}

/** Errors keyed by question id for one section. Empty when the section can be left. */
export function sectionErrors(content: FormContent, sectionIndex: number, answers: Answers): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const item of content.sections[sectionIndex]?.items ?? []) {
    if (item.kind !== "question") continue;
    const error = answerError(item, answers[item.id]);
    if (error) errors[item.id] = error;
  }
  return errors;
}

/**
 * Checks a whole submission the way the server must: answers only for sections the responder actually reached
 * (the rest are dropped), each one valid. Returns the cleaned answers or the errors.
 */
export function checkSubmission(
  content: FormContent,
  answers: Answers,
): { ok: true; answers: Answers } | { ok: false; errors: Record<string, string> } {
  const known = new Set(questionsOf(content).map((q) => q.id));
  const errors: Record<string, string> = {};
  const kept: Answers = {};
  for (const index of visitedSections(content, answers)) {
    Object.assign(errors, sectionErrors(content, index, answers));
    for (const item of content.sections[index].items) {
      if (item.kind === "question" && known.has(item.id) && isAnswered(item, answers[item.id])) {
        const a = answers[item.id];
        kept[item.id] = typeof a === "string" ? a.trim() : a;
      }
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, answers: kept };
}
