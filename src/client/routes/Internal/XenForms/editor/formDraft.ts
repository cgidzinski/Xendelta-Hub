import {
  type FormContent,
  type FormItem,
  type GoTo,
  type Question,
  type QuestionType,
  type Section,
  blankQuestion,
  formContentSchema,
  isGradable,
  newId,
} from "@shared/xenforms/form";

// The builder's draft: the whole form being edited, and pure helpers that change it. Every edit in the Questions tab is
// one of these, so the tests below cover what the builder can do without rendering it. Items are addressed by id, which is
// unique across the form.

export interface FormDraft {
  name: string;
  description: string;
  content: FormContent;
}

type Where = { section: number; index: number };

/** Where an item is, or null. */
export function locate(content: FormContent, id: string): Where | null {
  for (let section = 0; section < content.sections.length; section++) {
    const index = content.sections[section].items.findIndex((i) => i.id === id);
    if (index >= 0) return { section, index };
  }
  return null;
}

export function findItem(content: FormContent, id: string): FormItem | null {
  const at = locate(content, id);
  return at ? content.sections[at.section].items[at.index] : null;
}

const withSection = (content: FormContent, s: number, fn: (section: Section) => Section): FormContent => ({
  sections: content.sections.map((section, i) => (i === s ? fn(section) : section)),
});

/** Replace one item. */
export function updateItem(content: FormContent, id: string, fn: (item: FormItem) => FormItem): FormContent {
  const at = locate(content, id);
  if (!at) return content;
  return withSection(content, at.section, (s) => ({
    ...s,
    items: s.items.map((item, i) => (i === at.index ? fn(item) : item)),
  }));
}

/** Replace one question (other kinds of item are left alone). */
export function updateQuestion(content: FormContent, id: string, fn: (q: Question) => Question): FormContent {
  return updateItem(content, id, (item) => (item.kind === "question" ? fn(item) : item));
}

/** Insert after the item `afterId`, or at the end of `section` (default: the last section) when there is none. */
export function insertItem(
  content: FormContent,
  item: FormItem,
  afterId: string | null,
  section?: number,
): FormContent {
  const at = afterId ? locate(content, afterId) : null;
  const s = at ? at.section : Math.min(section ?? content.sections.length - 1, content.sections.length - 1);
  const index = at ? at.index + 1 : content.sections[s].items.length;
  return withSection(content, s, (sec) => ({
    ...sec,
    items: [...sec.items.slice(0, index), item, ...sec.items.slice(index)],
  }));
}

export function removeItem(content: FormContent, id: string): FormContent {
  return { sections: content.sections.map((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) })) };
}

/** A copy of the item right below it, with its own id. Option ids stay, so its answer key still matches. */
export function duplicateItem(content: FormContent, id: string): { content: FormContent; id: string | null } {
  const item = findItem(content, id);
  if (!item) return { content, id: null };
  const copy = { ...structuredClone(item), id: newId() };
  return { content: insertItem(content, copy, id), id: copy.id };
}

/** Every item in form order, with its section. */
const flat = (content: FormContent) =>
  content.sections.flatMap((s, section) => s.items.map((item) => ({ item, section })));

/**
 * Moves an item one place up or down. At the edge of a section it crosses into the neighbouring section (to its end
 * when moving up, its start when moving down), so a question can be moved anywhere with the arrows alone.
 */
export function moveItem(content: FormContent, id: string, delta: -1 | 1): FormContent {
  const at = locate(content, id);
  if (!at) return content;
  const items = content.sections[at.section].items;
  const target = at.index + delta;
  if (target >= 0 && target < items.length) {
    const next = [...items];
    [next[at.index], next[target]] = [next[target], next[at.index]];
    return withSection(content, at.section, (s) => ({ ...s, items: next }));
  }
  const toSection = at.section + delta;
  if (toSection < 0 || toSection >= content.sections.length) return content;
  const item = items[at.index];
  const without = removeItem(content, id);
  return withSection(without, toSection, (s) => ({
    ...s,
    items: delta < 0 ? [...s.items, item] : [item, ...s.items],
  }));
}

/** Drag and drop: puts `id` where `overId` is (before it when moving up, after it when moving down). */
export function moveItemTo(content: FormContent, id: string, overId: string): FormContent {
  if (id === overId) return content;
  const order = flat(content).map((e) => e.item.id);
  const from = order.indexOf(id);
  const to = order.indexOf(overId);
  if (from < 0 || to < 0) return content;
  const item = findItem(content, id) as FormItem;
  const without = removeItem(content, id);
  const at = locate(without, overId) as Where;
  const index = from < to ? at.index + 1 : at.index;
  return withSection(without, at.section, (s) => ({
    ...s,
    items: [...s.items.slice(0, index), item, ...s.items.slice(index)],
  }));
}

/** A question of another type. The title, description, required flag and fitting options carry over; points stay. */
export function changeType(content: FormContent, id: string, type: QuestionType): FormContent {
  return updateQuestion(content, id, (q) => {
    if (q.type === type) return q;
    const next = blankQuestion(type, q);
    return q.quiz && isGradable(next) ? { ...next, quiz: { points: q.quiz.points, answers: [] } } : next;
  });
}

// ---------- sections ----------

/**
 * Starts a new section after `afterId`: the items below it move into the new section, which takes over where the old one
 * went next. With no item, an empty section is added at the end.
 */
export function addSection(content: FormContent, afterId: string | null): { content: FormContent; id: string } {
  const id = newId();
  const at = afterId ? locate(content, afterId) : null;
  if (!at) {
    return { content: { sections: [...content.sections, { id, title: "", items: [], next: "next" }] }, id };
  }
  const source = content.sections[at.section];
  const created: Section = { id, title: "", items: source.items.slice(at.index + 1), next: source.next };
  const sections = [...content.sections];
  sections.splice(at.section, 1, { ...source, items: source.items.slice(0, at.index + 1), next: "next" }, created);
  return { content: { sections }, id };
}

export function updateSection(content: FormContent, id: string, patch: Partial<Omit<Section, "id" | "items">>) {
  return { sections: content.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
}

const dropJumpsTo = (goTo: GoTo | undefined, gone: string): GoTo | undefined => (goTo === gone ? "next" : goTo);

/**
 * Removes a section but keeps its questions: they join the section above (or the one below, for the first). Anything
 * that jumped to the removed section continues to the next one instead. The last section can't be removed.
 */
export function removeSection(content: FormContent, id: string): FormContent {
  const index = content.sections.findIndex((s) => s.id === id);
  if (index < 0 || content.sections.length === 1) return content;
  const removed = content.sections[index];
  const into = index === 0 ? 1 : index - 1;
  const sections = content.sections
    .map((s, i) => {
      if (i !== into) return s;
      const items = index === 0 ? [...removed.items, ...s.items] : [...s.items, ...removed.items];
      return { ...s, items, ...(index > 0 ? { next: removed.next } : {}) };
    })
    .filter((s) => s.id !== id)
    .map((s) => ({
      ...s,
      next: dropJumpsTo(s.next, id) ?? "next",
      items: s.items.map((item) =>
        item.kind === "question" && "options" in item
          ? { ...item, options: item.options.map((o) => ({ ...o, goTo: dropJumpsTo(o.goTo, id) })) }
          : item,
      ),
    }));
  return { sections };
}

// ---------- one question ----------

type WithOptions = Extract<Question, { options: unknown }>;
type WithGrid = Extract<Question, { rows: unknown }>;

export function addOption(q: Question): Question {
  if (!("options" in q)) return q;
  return { ...q, options: [...q.options, { id: newId(), label: `Option ${q.options.length + 1}` }] } as WithOptions;
}

export function removeOption(q: Question, optionId: string): Question {
  if (!("options" in q) || q.options.length <= 1) return q;
  const next = { ...q, options: q.options.filter((o) => o.id !== optionId) } as WithOptions;
  return q.quiz ? { ...next, quiz: { ...q.quiz, answers: q.quiz.answers.filter((a) => a !== optionId) } } : next;
}

export function updateOption(q: Question, optionId: string, patch: { label?: string; goTo?: GoTo | undefined }) {
  if (!("options" in q)) return q;
  return { ...q, options: q.options.map((o) => (o.id === optionId ? { ...o, ...patch } : o)) } as WithOptions;
}

export function setOther(q: Question, on: boolean): Question {
  if (q.type !== "multiple_choice" && q.type !== "checkboxes") return q;
  return { ...q, other: on };
}

export function addLine(q: Question, which: "rows" | "columns"): Question {
  if (!("rows" in q)) return q;
  const list = q[which];
  const label = `${which === "rows" ? "Row" : "Column"} ${list.length + 1}`;
  return { ...q, [which]: [...list, { id: newId(), label }] } as WithGrid;
}

export function removeLine(q: Question, which: "rows" | "columns", lineId: string): Question {
  if (!("rows" in q) || q[which].length <= 1) return q;
  return { ...q, [which]: q[which].filter((l) => l.id !== lineId) } as WithGrid;
}

export function renameLine(q: Question, which: "rows" | "columns", lineId: string, label: string): Question {
  if (!("rows" in q)) return q;
  return { ...q, [which]: q[which].map((l) => (l.id === lineId ? { ...l, label } : l)) } as WithGrid;
}

// ---------- quiz ----------

const quizOf = (q: Question) => q.quiz ?? { points: 1, answers: [] };

export function setPoints(q: Question, points: number): Question {
  const safe = Number.isFinite(points) ? Math.max(0, Math.min(100, Math.round(points))) : 0;
  return { ...q, quiz: { ...quizOf(q), points: safe } };
}

/** Marks an option right or wrong. Multiple choice and dropdown have one right answer; checkboxes may have several. */
export function toggleCorrect(q: Question, optionId: string): Question {
  const quiz = quizOf(q);
  const has = quiz.answers.includes(optionId);
  const answers =
    q.type === "checkboxes"
      ? has
        ? quiz.answers.filter((a) => a !== optionId)
        : [...quiz.answers, optionId]
      : has
        ? []
        : [optionId];
  return { ...q, quiz: { ...quiz, answers } };
}

/** Accepted answers to a short-answer question, one per line in the builder. */
export function setAcceptedAnswers(q: Question, text: string): Question {
  const answers = text
    .split("\n")
    .map((a) => a.trim())
    .filter(Boolean)
    .slice(0, 50);
  return { ...q, quiz: { ...quizOf(q), answers } };
}

export function setFeedback(q: Question, which: "correct" | "incorrect", text: string): Question {
  const quiz = quizOf(q);
  return { ...q, quiz: { ...quiz, feedback: { ...quiz.feedback, [which]: text || undefined } } };
}

// ---------- checking ----------

/** Why the draft can't be saved yet, in words, or null when it can. */
export function draftProblem(content: FormContent): string | null {
  const result = formContentSchema.safeParse(content);
  if (result.success) return null;
  const issue = result.error.issues[0];
  if (issue.path.includes("alt")) return "Describe each picture for people who can't see it, then it saves.";
  if (issue.path.includes("options")) return "Each choice question needs at least one option.";
  return issue.message && issue.message !== "Invalid input"
    ? issue.message
    : "Something in the form isn't finished yet.";
}

/** The image blocks' pictures, to tell an unsaved upload from one the server already has. */
export const pictureIds = (content: FormContent) =>
  content.sections.flatMap((s) => s.items.flatMap((i) => (i.kind === "image" ? [i.fileId] : [])));
