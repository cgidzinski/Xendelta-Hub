import type { Answers } from "@shared/xenforms/answers";
import { type FormContent, questionsOf } from "@shared/xenforms/form";
import { correctAnswerText, gradeResponse } from "@shared/xenforms/grading";
import type { QuizResult } from "../../../../hooks/xenforms/useXenForms";

// Pure helpers for filling in a form: how dates and times are stored, where a draft is kept, and the private link a
// responder keeps to come back to their answers.

const pad = (n: number) => String(n).padStart(2, "0");

/** A picked date as stored in an answer: "YYYY-MM-DD" in the responder's own calendar (no time zone shift). */
export function dateToAnswer(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The stored "YYYY-MM-DD" back as a local date for the picker, or null. */
export function answerToDate(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A picked time as stored in an answer: "HH:mm", 24-hour. */
export function timeToAnswer(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The stored "HH:mm" back as a date (today, at that time) for the picker, or null. */
export function answerToTime(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
  if (!m) return null;
  const d = new Date();
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

/** Where a half-filled form is kept in this browser, per form link. */
export const draftKey = (token: string) => `xenforms-draft:${token}`;

/** Only a plain object of answers is trusted back from storage. */
export const isAnswers = (v: unknown): v is Answers => !!v && typeof v === "object" && !Array.isArray(v);

/** The link a responder keeps to change their answers or see a score released later. */
export function privateLink(origin: string, token: string, responseId: string, editToken: string): string {
  const params = new URLSearchParams({ r: responseId, k: editToken });
  return `${origin}/f/${token}?${params.toString()}`;
}

/** The "Page 2 of 3" progress, as a percentage for the bar. */
export const progressPercent = (page: number, pages: number) => (pages <= 0 ? 0 : Math.round((page / pages) * 100));

/** The marks a quiz would give these answers, worked out in the browser (the editor's preview sends nothing). */
export function previewResult(content: FormContent, answers: Answers): QuizResult {
  const grade = gradeResponse(content, answers);
  return {
    score: grade.score,
    max: grade.max,
    questions: questionsOf(content)
      .filter((q) => grade.perQuestion[q.id])
      .map((q) => {
        const g = grade.perQuestion[q.id];
        return {
          id: q.id,
          title: q.title,
          ...g,
          correct_answer: g.correct ? undefined : correctAnswerText(q) || undefined,
        };
      }),
  };
}
