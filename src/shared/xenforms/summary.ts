import type { Answer, Answers, ChoiceAnswer, GridAnswer } from "./answers";
import { isAnswered } from "./answers";
import { type FormContent, type Question, isChoice, isGrid, questionsOf } from "./form";

// The Responses tab's summary and the CSV download, both built from the same responses.

export interface ResponseLike {
  answers: Answers;
  submitted_at: string | Date;
  score?: number | null;
  max_score?: number | null;
  respondent?: string | null;
}

export type QuestionSummary =
  | {
      kind: "choice";
      id: string;
      title: string;
      answered: number;
      counts: { id: string; label: string; count: number }[];
      other: string[];
    }
  | {
      kind: "scale";
      id: string;
      title: string;
      answered: number;
      counts: { value: number; count: number }[];
      average: number | null;
    }
  | {
      kind: "grid";
      id: string;
      title: string;
      answered: number;
      columns: { id: string; label: string }[];
      rows: { id: string; label: string; counts: number[] }[];
    }
  | { kind: "text"; id: string; title: string; answered: number; samples: string[] };

export interface FormSummary {
  responses: number;
  questions: QuestionSummary[];
  /** Quiz forms only: how many people got each total score, lowest first. */
  scores?: { score: number; count: number }[];
  averageScore?: number | null;
  maxScore?: number;
}

/** How many free-text answers the summary shows per question (the rest are in Individual and the CSV). */
export const TEXT_SAMPLES = 50;

function summarizeQuestion(q: Question, answers: Answer[]): QuestionSummary {
  const given = answers.filter((a) => isAnswered(q, a));
  const answered = given.length;
  const title = q.title || "Untitled question";
  if (isChoice(q)) {
    const counts = q.options.map((o) => ({ id: o.id, label: o.label, count: 0 }));
    const other: string[] = [];
    for (const a of given as ChoiceAnswer[]) {
      for (const id of a.ids) {
        const row = counts.find((c) => c.id === id);
        if (row) row.count += 1;
      }
      if (a.other?.trim()) other.push(a.other.trim());
    }
    return { kind: "choice", id: q.id, title, answered, counts, other };
  }
  if (q.type === "linear_scale" || q.type === "rating") {
    const low = q.type === "rating" ? 1 : q.min;
    const high = q.type === "rating" ? q.stars : q.max;
    const counts = Array.from({ length: high - low + 1 }, (_, i) => ({ value: low + i, count: 0 }));
    let total = 0;
    for (const a of given as number[]) {
      const row = counts.find((c) => c.value === a);
      if (row) row.count += 1;
      total += a;
    }
    return { kind: "scale", id: q.id, title, answered, counts, average: answered ? total / answered : null };
  }
  if (isGrid(q)) {
    const rows = q.rows.map((r) => ({ id: r.id, label: r.label, counts: q.columns.map(() => 0) }));
    for (const a of given as GridAnswer[]) {
      for (const row of rows) {
        for (const col of a[row.id] ?? []) {
          const at = q.columns.findIndex((c) => c.id === col);
          if (at >= 0) row.counts[at] += 1;
        }
      }
    }
    return {
      kind: "grid",
      id: q.id,
      title,
      answered,
      columns: q.columns.map((c) => ({ id: c.id, label: c.label })),
      rows,
    };
  }
  return { kind: "text", id: q.id, title, answered, samples: (given as string[]).slice(0, TEXT_SAMPLES) };
}

/** `responses` newest first, so text samples show the latest answers. */
export function summarize(content: FormContent, responses: ResponseLike[], quiz = false): FormSummary {
  const summary: FormSummary = {
    responses: responses.length,
    questions: questionsOf(content).map((q) =>
      summarizeQuestion(
        q,
        responses.map((r) => r.answers[q.id]),
      ),
    ),
  };
  if (quiz) {
    const scored = responses.filter((r) => typeof r.score === "number");
    const tally = new Map<number, number>();
    for (const r of scored) tally.set(r.score as number, (tally.get(r.score as number) ?? 0) + 1);
    summary.scores = [...tally.entries()].sort((a, b) => a[0] - b[0]).map(([score, count]) => ({ score, count }));
    summary.averageScore = scored.length
      ? scored.reduce((sum, r) => sum + (r.score as number), 0) / scored.length
      : null;
    summary.maxScore = scored[0]?.max_score ?? undefined;
  }
  return summary;
}

/** One answer as plain text: what a cell in the CSV or a line in Individual shows. */
export function formatAnswer(q: Question, a: Answer | undefined): string {
  if (!isAnswered(q, a)) return "";
  if (isChoice(q)) {
    const c = a as ChoiceAnswer;
    const labels = c.ids.map((id) => q.options.find((o) => o.id === id)?.label ?? "");
    if (c.other?.trim()) labels.push(`Other: ${c.other.trim()}`);
    return labels.filter(Boolean).join("; ");
  }
  if (isGrid(q)) {
    const g = a as GridAnswer;
    return q.rows
      .filter((r) => g[r.id]?.length)
      .map((r) => `${r.label}: ${g[r.id].map((c) => q.columns.find((col) => col.id === c)?.label ?? "").join(", ")}`)
      .join("; ");
  }
  return String(a);
}

/** The CSV's header and rows. A grid gets one column per row, so each cell holds one choice set. */
export function csvTable(content: FormContent, responses: ResponseLike[], quiz = false): string[][] {
  const questions = questionsOf(content);
  const header = ["Submitted at", "Respondent"];
  if (quiz) header.push("Score");
  for (const q of questions) {
    const name = q.title || "Untitled question";
    if (isGrid(q)) for (const r of q.rows) header.push(`${name} [${r.label}]`);
    else header.push(name);
  }
  const rows = responses.map((r) => {
    const at = r.submitted_at instanceof Date ? r.submitted_at.toISOString() : r.submitted_at;
    const row = [at, r.respondent ?? ""];
    if (quiz) row.push(typeof r.score === "number" ? `${r.score} / ${r.max_score ?? ""}` : "");
    for (const q of questions) {
      const a = r.answers[q.id];
      if (isGrid(q)) {
        const g = (isAnswered(q, a) ? a : {}) as GridAnswer;
        for (const row2 of q.rows) {
          row.push((g[row2.id] ?? []).map((c) => q.columns.find((col) => col.id === c)?.label ?? "").join(", "));
        }
      } else row.push(formatAnswer(q, a));
    }
    return row;
  });
  return [header, ...rows];
}
