import {
  checklistToText,
  normalizeLabels,
  textToChecklist,
  type NoteColor,
  type NoteType,
} from "@shared/xennote/notes";
import type { XenNote, XenNoteInput, XenNoteItem, XenNoteLink } from "../../../types/XenNote";

// The values of the note editor, and the pure helpers around them (what the tests cover).

export interface NoteDraft {
  type: NoteType;
  title: string;
  body: string;
  checklist: XenNoteItem[];
  link: XenNoteLink;
  color: NoteColor;
  pinned: boolean;
  archived: boolean;
  labels: string[];
  /** Photos chosen for a note that has not been saved yet; uploaded right after it is created. */
  pendingImages: File[];
}

export const emptyLink = (): XenNoteLink => ({ url: "", title: "", description: "" });

export const emptyDraft = (overrides: Partial<NoteDraft> = {}): NoteDraft => ({
  type: "text",
  title: "",
  body: "",
  checklist: [],
  link: emptyLink(),
  color: "default",
  pinned: false,
  archived: false,
  labels: [],
  pendingImages: [],
  ...overrides,
});

export const draftFromNote = (note: XenNote): NoteDraft => ({
  type: note.type,
  title: note.title,
  body: note.body,
  checklist: note.checklist.map((c) => ({ ...c })),
  link: { ...note.link },
  color: note.color,
  pinned: note.pinned,
  archived: note.archived,
  labels: [...note.labels],
  pendingImages: [],
});

/**
 * Switch a note's type without losing what was written. Text and checklist convert into each other
 * (lines become items, items become lines); everything else just changes the view.
 */
export function changeType(draft: NoteDraft, type: NoteType): NoteDraft {
  if (type === draft.type) return draft;
  const next = { ...draft, type };
  if (draft.type === "text" && type === "checklist") {
    next.checklist = textToChecklist(draft.body);
    next.body = "";
  } else if (draft.type === "checklist" && type === "text") {
    next.body = checklistToText(draft.checklist);
    next.checklist = [];
  }
  return next;
}

/** True when there is nothing worth saving: a note you opened and closed without typing. */
export function isEmptyDraft(d: NoteDraft): boolean {
  return (
    !d.title.trim() &&
    !d.body.trim() &&
    d.checklist.every((i) => !i.text.trim()) &&
    !d.link.url.trim() &&
    !d.link.title.trim() &&
    !d.link.description.trim() &&
    d.pendingImages.length === 0
  );
}

/** What is sent to the server: only what belongs to the note's type. */
export function toInput(d: NoteDraft): XenNoteInput {
  const base: XenNoteInput = {
    type: d.type,
    title: d.title,
    color: d.color,
    pinned: d.pinned,
    archived: d.archived,
    labels: normalizeLabels(d.labels),
  };
  if (d.type === "checklist") return { ...base, body: "", checklist: d.checklist.filter((i) => i.text.trim()) };
  if (d.type === "link") return { ...base, body: "", link: d.link };
  return { ...base, body: d.body };
}

/** Whether two drafts differ in what would be saved (photos still waiting to upload count by number). */
export function isDirty(a: NoteDraft, b: NoteDraft): boolean {
  const content = (draft: NoteDraft) => {
    const input = toInput(draft);
    return { ...input, checklist: input.checklist?.map(({ text, done }) => ({ text: text.trim(), done })) };
  };
  return a.pendingImages.length !== b.pendingImages.length || JSON.stringify(content(a)) !== JSON.stringify(content(b));
}

/** The web address's host, for showing a link note compactly. Falls back to the raw text. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Move checklist item `from` to position `to` (drag to reorder). Out-of-range moves change nothing. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Move an unticked checklist item one place up (-1) or down (+1) among the unticked ones, which are what the editor
 * lists first (ticked items sit in the "Completed" group and keep their own order). `index` is the item's place in
 * the whole list. Returns the list unchanged when the item is already first or last, or is itself ticked.
 */
export function moveAmongActive<T extends { done: boolean }>(items: T[], index: number, direction: -1 | 1): T[] {
  if (!items[index] || items[index].done) return items;
  for (let target = index + direction; target >= 0 && target < items.length; target += direction) {
    if (!items[target].done) return moveItem(items, index, target);
  }
  return items;
}

/** Ticked items out of those with text, for the card's progress bar. */
export function checklistProgress(items: Array<{ text: string; done: boolean }>): { done: number; total: number } {
  const real = items.filter((i) => i.text.trim());
  return { done: real.filter((i) => i.done).length, total: real.length };
}

const CARD_OPEN = 8;
const CARD_DONE = 3;

/**
 * What a list's card shows: what is left to do first, then a few finished items, and how many of each didn't fit.
 * `index` is the item's place in the whole list, so ticking it on the card changes the right one.
 */
export function cardItems<T extends { text: string; done: boolean }>(items: T[]) {
  const real = items.map((item, index) => ({ item, index })).filter((x) => x.item.text.trim());
  const open = real.filter((x) => !x.item.done);
  const done = real.filter((x) => x.item.done);
  return {
    open: open.slice(0, CARD_OPEN),
    done: done.slice(0, CARD_DONE),
    moreOpen: Math.max(0, open.length - CARD_OPEN),
    moreDone: Math.max(0, done.length - CARD_DONE),
  };
}

/** Turn a note into a list or back, always leaving a list with a row to type in. */
export function toggleList(draft: NoteDraft): NoteDraft {
  const next = changeType(draft, draft.type === "checklist" ? "text" : "checklist");
  return next.type === "checklist" && next.checklist.length === 0
    ? { ...next, checklist: [{ text: "", done: false }] }
    : next;
}

/** Split text into plain pieces and web addresses (trailing punctuation stays outside the address). */
export function splitLinks(text: string): Array<{ text: string; url?: string }> {
  const parts: Array<{ text: string; url?: string }> = [];
  const re = /https?:\/\/[^\s<>"']+/gi;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    const url = m[0].replace(/[.,;:!?)\]]+$/, "");
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: url, url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
