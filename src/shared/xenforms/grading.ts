import type { Answer, Answers, ChoiceAnswer } from "./answers";
import { type FormContent, type Question, isChoice, isGradable, questionsOf } from "./form";

// Quiz marking. A question scores its points only when the answer is fully right (no partial credit).

export interface QuestionGrade {
  points: number;
  max: number;
  correct: boolean;
  /** The question's note for a right or wrong answer, when it has one. */
  feedback?: string;
}

export interface Grade {
  score: number;
  max: number;
  perQuestion: Record<string, QuestionGrade>;
}

const normalise = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function isCorrect(q: Question, a: Answer | undefined): boolean {
  const key = q.quiz?.answers ?? [];
  if (!key.length || a === undefined) return false;
  if (q.type === "short") return typeof a === "string" && key.some((k) => normalise(k) === normalise(a));
  if (isChoice(q)) {
    const c = a as ChoiceAnswer;
    if (!c || !Array.isArray(c.ids) || c.other?.trim()) return false;
    const picked = new Set(c.ids);
    return picked.size === key.length && key.every((id) => picked.has(id));
  }
  return false;
}

/** Marks every gradable question that has points or an answer key. Questions without a key are not scored. */
export function gradeResponse(content: FormContent, answers: Answers): Grade {
  const perQuestion: Record<string, QuestionGrade> = {};
  let score = 0;
  let max = 0;
  for (const q of questionsOf(content)) {
    if (!isGradable(q) || !q.quiz || !q.quiz.answers.length) continue;
    const correct = isCorrect(q, answers[q.id]);
    const points = correct ? q.quiz.points : 0;
    const feedback = correct ? q.quiz.feedback?.correct : q.quiz.feedback?.incorrect;
    perQuestion[q.id] = {
      points,
      max: q.quiz.points,
      correct,
      ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
    };
    score += points;
    max += q.quiz.points;
  }
  return { score, max, perQuestion };
}

/** The right answers, in words, for showing after scores are released ("Also correct: Glass mosaic"). */
export function correctAnswerText(q: Question): string {
  const key = q.quiz?.answers ?? [];
  if (q.type === "short") return key.join(", ");
  if (isChoice(q))
    return q.options
      .filter((o) => key.includes(o.id))
      .map((o) => o.label)
      .join(", ");
  return "";
}
