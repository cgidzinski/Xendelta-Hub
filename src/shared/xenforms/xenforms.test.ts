import { describe, it, expect } from "vitest";
import { type FormContent, blankQuestion, formContentSchema, imageFileIds, publicContent, questionsOf } from "./form";
import { answerError, checkSubmission, nextSection, visitedSections } from "./answers";
import { gradeResponse } from "./grading";
import { type ResponseLike, csvTable, formatAnswer, summarize } from "./summary";
import { TEMPLATE_KEYS, templateFor } from "./templates";

// A two-section RSVP: "No" submits straight away, "Yes" goes on to the details section.
function rsvp(): FormContent {
  return {
    sections: [
      {
        id: "s1",
        title: "About you",
        next: "next",
        items: [
          { kind: "question", id: "name", type: "short", title: "Name", required: true },
          {
            kind: "question",
            id: "come",
            type: "multiple_choice",
            title: "Can you make it?",
            required: true,
            options: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No", goTo: "submit" },
            ],
          },
          { kind: "image", id: "pic", fileId: "a".repeat(24), alt: "The garden" },
        ],
      },
      {
        id: "s2",
        title: "Details",
        next: "submit",
        items: [
          { kind: "question", id: "guests", type: "linear_scale", title: "Guests", required: true, min: 0, max: 5 },
          {
            kind: "question",
            id: "bring",
            type: "mc_grid",
            title: "Bring",
            required: false,
            rows: [
              { id: "r1", label: "Drinks" },
              { id: "r2", label: "Dessert" },
            ],
            columns: [
              { id: "c1", label: "None" },
              { id: "c2", label: "Some" },
            ],
          },
        ],
      },
    ],
  };
}

function quiz(): FormContent {
  return {
    sections: [
      {
        id: "s1",
        title: "",
        next: "next",
        items: [
          {
            kind: "question",
            id: "tiles",
            type: "checkboxes",
            title: "Tiles",
            required: true,
            options: [
              { id: "a", label: "Ceramic" },
              { id: "b", label: "Marble" },
              { id: "c", label: "Glass" },
            ],
            quiz: {
              points: 2,
              answers: ["a", "c"],
              feedback: { correct: "Well done", incorrect: "Also correct: Glass" },
            },
          },
          {
            kind: "question",
            id: "word",
            type: "short",
            title: "Capital",
            required: false,
            quiz: { points: 1, answers: ["Paris"] },
          },
          { kind: "question", id: "free", type: "paragraph", title: "Notes", required: false },
        ],
      },
    ],
  };
}

describe("form schema", () => {
  it("accepts a valid form and every template", () => {
    expect(formContentSchema.safeParse(rsvp()).success).toBe(true);
    for (const key of TEMPLATE_KEYS)
      expect(formContentSchema.safeParse(templateFor(key).content).success, key).toBe(true);
  });

  it("rejects a jump to a section that does not exist, and duplicate ids", () => {
    const broken = rsvp();
    broken.sections[0].next = "gone";
    expect(formContentSchema.safeParse(broken).success).toBe(false);
    const dup = rsvp();
    dup.sections[1].items[0].id = "name";
    expect(formContentSchema.safeParse(dup).success).toBe(false);
  });

  it("requires alt text on an image", () => {
    const form = rsvp();
    (form.sections[0].items[2] as { alt: string }).alt = " ";
    expect(formContentSchema.safeParse(form).success).toBe(false);
  });

  it("lists questions and images in order", () => {
    expect(questionsOf(rsvp()).map((q) => q.id)).toEqual(["name", "come", "guests", "bring"]);
    expect(imageFileIds(rsvp())).toEqual(["a".repeat(24)]);
  });

  it("changing a question's type keeps its title and options where they fit", () => {
    const q = blankQuestion("checkboxes", questionsOf(rsvp())[1]);
    expect(q.title).toBe("Can you make it?");
    expect("options" in q && q.options.map((o) => o.id)).toEqual(["yes", "no"]);
    expect(blankQuestion("rating", q)).toMatchObject({ type: "rating", stars: 5, title: "Can you make it?" });
  });
});

describe("branching", () => {
  it("follows an option's jump, else the section's own next", () => {
    const form = rsvp();
    expect(nextSection(form, 0, { come: { ids: ["no"] } })).toBe("submit");
    expect(nextSection(form, 0, { come: { ids: ["yes"] } })).toBe(1);
    expect(visitedSections(form, { come: { ids: ["yes"] } })).toEqual([0, 1]);
    expect(visitedSections(form, { come: { ids: ["no"] } })).toEqual([0]);
  });

  it("stops at a loop instead of running forever", () => {
    const form = rsvp();
    form.sections[1].next = "s1";
    expect(visitedSections(form, { come: { ids: ["yes"] } })).toEqual([0, 1]);
  });
});

describe("checking answers", () => {
  const [name, come, guests, bring] = questionsOf(rsvp());

  it("explains each kind of wrong answer", () => {
    expect(answerError(name, "")).toBe("This question is required");
    expect(answerError(come, { ids: ["yes", "no"] })).toBe("Choose one option");
    expect(answerError(come, { ids: ["nope"] })).toBe("That option is no longer available");
    expect(answerError(guests, 9)).toBe("Choose a number from 0 to 5");
    expect(answerError(bring, { r1: ["c1", "c2"] })).toBe("Choose one in each row");
    expect(answerError(blankQuestion("date"), "2026-02-30")).toBe("Enter a valid date");
    expect(answerError({ ...blankQuestion("short"), type: "short", rule: "email" }, "nope")).toMatch(/email/);
    expect(answerError(bring, undefined)).toBeNull();
  });

  it("drops answers for sections the responder skipped", () => {
    const result = checkSubmission(rsvp(), { name: " Priya ", come: { ids: ["no"] }, guests: 3 });
    expect(result).toEqual({ ok: true, answers: { name: "Priya", come: { ids: ["no"] } } });
  });

  it("requires questions only in sections the responder reached", () => {
    const result = checkSubmission(rsvp(), { name: "Priya", come: { ids: ["yes"] } });
    expect(result).toEqual({ ok: false, errors: { guests: "This question is required" } });
  });
});

describe("grading", () => {
  it("scores all-or-nothing and returns the matching feedback", () => {
    const right = gradeResponse(quiz(), { tiles: { ids: ["c", "a"] }, word: "  paris " });
    expect(right.score).toBe(3);
    expect(right.max).toBe(3);
    expect(right.perQuestion.tiles).toEqual({ points: 2, max: 2, correct: true, feedback: "Well done" });

    const half = gradeResponse(quiz(), { tiles: { ids: ["a"] } });
    expect(half.score).toBe(0);
    expect(half.perQuestion.tiles.feedback).toBe("Also correct: Glass");
    expect(half.perQuestion.word.correct).toBe(false);
    expect(half.perQuestion.free).toBeUndefined();
  });

  it("the public copy of a form has no answer key or feedback", () => {
    const copy = publicContent(quiz());
    const tiles = questionsOf(copy)[0];
    expect(tiles.quiz).toEqual({ points: 2, answers: [] });
    expect(JSON.stringify(copy)).not.toContain("Well done");
  });
});

describe("summary and CSV", () => {
  const responses: ResponseLike[] = [
    {
      answers: { name: "Priya", come: { ids: ["yes"] }, guests: 3, bring: { r1: ["c2"] } },
      submitted_at: "2026-06-01T10:00:00Z",
    },
    { answers: { name: "Sam", come: { ids: ["no"] } }, submitted_at: "2026-06-01T09:00:00Z" },
  ];

  it("counts choices, averages scales and tallies grids", () => {
    const s = summarize(rsvp(), responses);
    expect(s.responses).toBe(2);
    expect(s.questions[1]).toMatchObject({ kind: "choice", answered: 2, counts: [{ count: 1 }, { count: 1 }] });
    expect(s.questions[2]).toMatchObject({ kind: "scale", answered: 1, average: 3 });
    expect(s.questions[3]).toMatchObject({ kind: "grid", rows: [{ counts: [0, 1] }, { counts: [0, 0] }] });
    expect(s.questions[0]).toMatchObject({ kind: "text", samples: ["Priya", "Sam"] });
  });

  it("writes one CSV column per question and per grid row", () => {
    const [header, first] = csvTable(rsvp(), responses);
    expect(header).toEqual([
      "Submitted at",
      "Respondent",
      "Name",
      "Can you make it?",
      "Guests",
      "Bring [Drinks]",
      "Bring [Dessert]",
    ]);
    expect(first).toEqual(["2026-06-01T10:00:00Z", "", "Priya", "Yes", "3", "Some", ""]);
  });

  it("formats an answer as text", () => {
    const [, come, , bring] = questionsOf(rsvp());
    expect(formatAnswer(come, { ids: ["yes"] })).toBe("Yes");
    expect(formatAnswer(bring, { r1: ["c1"], r2: ["c2"] })).toBe("Drinks: None; Dessert: Some");
  });
});
