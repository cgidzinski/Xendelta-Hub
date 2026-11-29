import { describe, it, expect } from "vitest";
import type { FormContent, Question } from "@shared/xenforms/form";
import {
  addLine,
  addOption,
  addSection,
  changeType,
  draftProblem,
  duplicateItem,
  findItem,
  insertItem,
  moveItem,
  moveItemTo,
  removeItem,
  removeLine,
  removeOption,
  removeSection,
  setAcceptedAnswers,
  setFeedback,
  setOther,
  setPoints,
  toggleCorrect,
  updateOption,
  updateQuestion,
  updateSection,
} from "./formDraft";

const q = (id: string, title = id): Question => ({
  kind: "question",
  id,
  type: "multiple_choice",
  title,
  required: false,
  options: [
    { id: `${id}-a`, label: "A" },
    { id: `${id}-b`, label: "B" },
  ],
});

function form(): FormContent {
  return {
    sections: [
      { id: "s1", title: "One", next: "next", items: [q("a"), q("b"), q("c")] },
      { id: "s2", title: "Two", next: "submit", items: [q("d")] },
    ],
  };
}

const order = (c: FormContent) => c.sections.map((s) => s.items.map((i) => i.id));

describe("form draft: items", () => {
  it("inserts after the selected item, or at the end", () => {
    expect(order(insertItem(form(), q("x"), "a"))).toEqual([["a", "x", "b", "c"], ["d"]]);
    expect(order(insertItem(form(), q("x"), null))).toEqual([
      ["a", "b", "c"],
      ["d", "x"],
    ]);
    expect(order(insertItem(form(), q("x"), null, 0))).toEqual([["a", "b", "c", "x"], ["d"]]);
  });

  it("removes and duplicates", () => {
    expect(order(removeItem(form(), "b"))).toEqual([["a", "c"], ["d"]]);
    const dup = duplicateItem(form(), "a");
    expect(order(dup.content)[0]).toHaveLength(4);
    const copy = findItem(dup.content, dup.id!) as Question;
    expect(copy).toMatchObject({ title: "a", options: [{ id: "a-a" }, { id: "a-b" }] });
    expect(copy.id).not.toBe("a");
  });

  it("moves within a section and across its edges", () => {
    expect(order(moveItem(form(), "a", 1))).toEqual([["b", "a", "c"], ["d"]]);
    expect(order(moveItem(form(), "c", 1))).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(order(moveItem(form(), "d", -1))).toEqual([["a", "b", "c", "d"], []]);
    expect(moveItem(form(), "a", -1)).toEqual(form());
  });

  it("drops an item where another is", () => {
    expect(order(moveItemTo(form(), "a", "c"))).toEqual([["b", "c", "a"], ["d"]]);
    expect(order(moveItemTo(form(), "d", "a"))).toEqual([["d", "a", "b", "c"], []]);
    expect(order(moveItemTo(form(), "a", "d"))).toEqual([
      ["b", "c"],
      ["d", "a"],
    ]);
  });

  it("changes type keeping the title and options, and the points but not the key", () => {
    const quiz = updateQuestion(form(), "a", (x) => ({ ...x, quiz: { points: 3, answers: ["a-a"] } }));
    const boxes = findItem(changeType(quiz, "a", "checkboxes"), "a") as Question;
    expect(boxes).toMatchObject({ type: "checkboxes", title: "a", options: [{ id: "a-a" }, { id: "a-b" }] });
    expect(boxes.quiz).toEqual({ points: 3, answers: [] });
    expect(findItem(changeType(quiz, "a", "rating"), "a")).toMatchObject({ type: "rating", stars: 5 });
    expect((findItem(changeType(quiz, "a", "rating"), "a") as Question).quiz).toBeUndefined();
  });
});

describe("form draft: sections", () => {
  it("splits a section after an item; the new one takes over where the old went", () => {
    const { content, id } = addSection(form(), "a");
    expect(order(content)).toEqual([["a"], ["b", "c"], ["d"]]);
    expect(content.sections[0].next).toBe("next");
    expect(content.sections[1]).toMatchObject({ id, next: "next" });
    const last = addSection(form(), "d");
    expect(last.content.sections[2]).toMatchObject({ next: "submit", items: [] });
    expect(last.content.sections[1].next).toBe("next");
  });

  it("removes a section, keeping its questions and redirecting jumps to it", () => {
    const jumping = updateQuestion(form(), "a", (x) => updateOption(x, "a-a", { goTo: "s2" }));
    const merged = removeSection(updateSection(jumping, "s1", { next: "s2" }), "s2");
    expect(order(merged)).toEqual([["a", "b", "c", "d"]]);
    expect(merged.sections[0].next).toBe("submit");
    expect((findItem(merged, "a") as Extract<Question, { options: unknown }>).options[0].goTo).toBe("next");
    expect(order(removeSection(form(), "s1"))).toEqual([["a", "b", "c", "d"]]);
    const single: FormContent = { sections: [form().sections[0]] };
    expect(removeSection(single, "s1")).toEqual(single);
  });
});

describe("form draft: one question", () => {
  it("adds, renames and removes options, never the last one", () => {
    let x = addOption(q("a"));
    expect("options" in x && x.options.map((o) => o.label)).toEqual(["A", "B", "Option 3"]);
    x = updateOption(x, "a-a", { label: "Yes" });
    x = removeOption(removeOption(x, "a-b"), "a-a");
    expect("options" in x && x.options.length).toBe(1);
    expect(removeOption(x, ("options" in x && x.options[0].id) || "")).toBe(x);
    expect(setOther(q("a"), true)).toMatchObject({ other: true });
  });

  it("edits grid rows and columns", () => {
    const grid = changeType(form(), "a", "mc_grid");
    let g = findItem(grid, "a") as Question;
    g = addLine(addLine(g, "rows"), "columns");
    expect("rows" in g && [g.rows.length, g.columns.length]).toEqual([2, 2]);
    const firstRow = "rows" in g ? g.rows[0].id : "";
    expect("rows" in g && removeLine(g, "rows", firstRow)).toMatchObject({ rows: [{ label: "Row 2" }] });
  });

  it("keeps the answer key: one right answer for choice, several for checkboxes", () => {
    let x = toggleCorrect(q("a"), "a-a");
    expect(x.quiz?.answers).toEqual(["a-a"]);
    x = toggleCorrect(x, "a-b");
    expect(x.quiz?.answers).toEqual(["a-b"]);
    const boxes = { ...q("a"), type: "checkboxes" } as Question;
    expect(toggleCorrect(toggleCorrect(boxes, "a-a"), "a-b").quiz?.answers).toEqual(["a-a", "a-b"]);
    expect(removeOption(x, "a-b").quiz?.answers).toEqual([]);
    expect(setPoints(x, 250).quiz?.points).toBe(100);
    expect(setAcceptedAnswers(x, " Paris \n\nparis, France ").quiz?.answers).toEqual(["Paris", "paris, France"]);
    expect(setFeedback(x, "incorrect", "Try again").quiz?.feedback).toEqual({ incorrect: "Try again" });
  });
});

describe("form draft: checking", () => {
  it("says why a draft can't save", () => {
    expect(draftProblem(form())).toBeNull();
    const pic = insertItem(form(), { kind: "image", id: "p", fileId: "a".repeat(24), alt: "" }, "a");
    expect(draftProblem(pic)).toMatch(/Describe each picture/);
  });
});
