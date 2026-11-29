import { z } from "zod";

// The shape of a XenForms form: sections holding questions, text blocks and images. This zod schema is the one
// definition the server validates every save against and the client builds and fills forms from.

export const LIMITS = {
  sections: 20,
  itemsPerSection: 100,
  questions: 200,
  options: 50,
  gridLines: 20,
  title: 300,
  description: 2000,
  label: 300,
  feedback: 500,
  textAnswer: 10_000,
} as const;

export const QUESTION_TYPES = [
  "short",
  "paragraph",
  "multiple_choice",
  "checkboxes",
  "dropdown",
  "linear_scale",
  "rating",
  "date",
  "time",
  "mc_grid",
  "checkbox_grid",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** What a person sees in the type picker, in picker order. */
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  short: "Short answer",
  paragraph: "Paragraph",
  multiple_choice: "Multiple choice",
  checkboxes: "Checkboxes",
  dropdown: "Dropdown",
  linear_scale: "Linear scale",
  rating: "Rating",
  date: "Date",
  time: "Time",
  mc_grid: "Multiple-choice grid",
  checkbox_grid: "Checkbox grid",
};

export const CHOICE_TYPES = ["multiple_choice", "checkboxes", "dropdown"] as const;
export const GRID_TYPES = ["mc_grid", "checkbox_grid"] as const;
/** Types a quiz can mark. */
export const GRADABLE_TYPES = ["short", "multiple_choice", "checkboxes", "dropdown"] as const;

/** A form's colour: one of the hub's chart colours, which are checked for contrast on both themes. */
export const FORM_ACCENTS = [
  "#3987e5",
  "#d95926",
  "#199e70",
  "#c98500",
  "#d55181",
  "#008300",
  "#9085e9",
  "#e66767",
] as const;

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,24}$/, "Invalid id");
const title = z.string().max(LIMITS.title);
const description = z.string().max(LIMITS.description);
const label = z.string().max(LIMITS.label);

/** Where to go after a section, or after picking an option: the next section, the end, or a section by id. */
export const goToSchema = z.union([z.literal("next"), z.literal("submit"), idSchema]);
export type GoTo = z.infer<typeof goToSchema>;

const optionSchema = z.object({ id: idSchema, label, goTo: goToSchema.optional() });
const lineSchema = z.object({ id: idSchema, label });

const quizSchema = z.object({
  points: z.number().int().min(0).max(100),
  /** Option ids for a choice question; accepted answers (any of them, ignoring case and spaces) for a short answer. */
  answers: z.array(z.string().max(LIMITS.label)).max(LIMITS.options),
  feedback: z
    .object({
      correct: z.string().max(LIMITS.feedback).optional(),
      incorrect: z.string().max(LIMITS.feedback).optional(),
    })
    .optional(),
});
export type QuestionQuiz = z.infer<typeof quizSchema>;

const base = {
  kind: z.literal("question"),
  id: idSchema,
  title,
  description: description.optional(),
  required: z.boolean(),
  quiz: quizSchema.optional(),
};

const textRule = z.enum(["any", "email", "number", "url"]);

export const questionSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("short"), rule: textRule.optional() }),
  z.object({ ...base, type: z.literal("paragraph") }),
  z.object({
    ...base,
    type: z.literal("multiple_choice"),
    options: z.array(optionSchema).min(1).max(LIMITS.options),
    other: z.boolean().optional(),
  }),
  z.object({
    ...base,
    type: z.literal("checkboxes"),
    options: z.array(optionSchema).min(1).max(LIMITS.options),
    other: z.boolean().optional(),
  }),
  z.object({ ...base, type: z.literal("dropdown"), options: z.array(optionSchema).min(1).max(LIMITS.options) }),
  z.object({
    ...base,
    type: z.literal("linear_scale"),
    min: z.union([z.literal(0), z.literal(1)]),
    max: z.number().int().min(2).max(10),
    minLabel: label.optional(),
    maxLabel: label.optional(),
  }),
  z.object({ ...base, type: z.literal("rating"), stars: z.number().int().min(3).max(10) }),
  z.object({ ...base, type: z.literal("date") }),
  z.object({ ...base, type: z.literal("time") }),
  z.object({
    ...base,
    type: z.literal("mc_grid"),
    rows: z.array(lineSchema).min(1).max(LIMITS.gridLines),
    columns: z.array(lineSchema).min(1).max(LIMITS.gridLines),
  }),
  z.object({
    ...base,
    type: z.literal("checkbox_grid"),
    rows: z.array(lineSchema).min(1).max(LIMITS.gridLines),
    columns: z.array(lineSchema).min(1).max(LIMITS.gridLines),
  }),
]);
export type Question = z.infer<typeof questionSchema>;
export type ChoiceQuestion = Extract<Question, { type: (typeof CHOICE_TYPES)[number] }>;
export type GridQuestion = Extract<Question, { type: (typeof GRID_TYPES)[number] }>;

export const textBlockSchema = z.object({
  kind: z.literal("text"),
  id: idSchema,
  title,
  description: description.optional(),
});
export const imageBlockSchema = z.object({
  kind: z.literal("image"),
  id: idSchema,
  /** A file uploaded to this form (the server checks it belongs to the form). */
  fileId: z.string().regex(/^[a-f0-9]{24}$/),
  /** Read out by screen readers; required so every picture can be understood without seeing it. */
  alt: z.string().trim().min(1, "Describe the picture for people who can't see it").max(LIMITS.label),
  caption: label.optional(),
});

export const itemSchema = z.union([questionSchema, textBlockSchema, imageBlockSchema]);
export type FormItem = z.infer<typeof itemSchema>;
export type ImageBlock = z.infer<typeof imageBlockSchema>;

export const sectionSchema = z.object({
  id: idSchema,
  title,
  description: description.optional(),
  items: z.array(itemSchema).max(LIMITS.itemsPerSection),
  /** Where to go once this section is done, unless an answer in it says otherwise. */
  next: goToSchema,
});
export type Section = z.infer<typeof sectionSchema>;

/** The editable content of a form. Settings, sharing and members live beside it on the server. */
export const formContentSchema = z
  .object({ sections: z.array(sectionSchema).min(1).max(LIMITS.sections) })
  .superRefine((content, ctx) => {
    const sectionIds = new Set(content.sections.map((s) => s.id));
    if (sectionIds.size !== content.sections.length)
      ctx.addIssue({ code: "custom", message: "Two sections share an id" });
    const itemIds = new Set<string>();
    let questions = 0;
    const checkGoTo = (goTo: GoTo | undefined, path: (string | number)[]) => {
      if (goTo && goTo !== "next" && goTo !== "submit" && !sectionIds.has(goTo)) {
        ctx.addIssue({ code: "custom", path, message: "That section no longer exists" });
      }
    };
    content.sections.forEach((section, s) => {
      checkGoTo(section.next, ["sections", s, "next"]);
      section.items.forEach((item, i) => {
        if (itemIds.has(item.id))
          ctx.addIssue({ code: "custom", path: ["sections", s, "items", i], message: "Duplicate id" });
        itemIds.add(item.id);
        if (item.kind !== "question") return;
        questions += 1;
        if ("options" in item) {
          item.options.forEach((o, n) => checkGoTo(o.goTo, ["sections", s, "items", i, "options", n, "goTo"]));
        }
      });
    });
    if (questions > LIMITS.questions)
      ctx.addIssue({ code: "custom", message: `A form can have ${LIMITS.questions} questions` });
  });
export type FormContent = z.infer<typeof formContentSchema>;

export function isChoice(q: Question): q is ChoiceQuestion {
  return (CHOICE_TYPES as readonly string[]).includes(q.type);
}
export function isGrid(q: Question): q is GridQuestion {
  return (GRID_TYPES as readonly string[]).includes(q.type);
}
export function isGradable(q: Question): boolean {
  return (GRADABLE_TYPES as readonly string[]).includes(q.type);
}

/** Every question in form order. */
export function questionsOf(content: FormContent): Question[] {
  return content.sections.flatMap((s) => s.items.filter((i): i is Question => i.kind === "question"));
}

/** Every image a form shows, in order. */
export function imageFileIds(content: FormContent): string[] {
  return content.sections.flatMap((s) => s.items.flatMap((i) => (i.kind === "image" ? [i.fileId] : [])));
}

/** A short random id for a new section, question or option. */
export function newId(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(10);
  // Web Crypto exists in browsers and in Node 19+; typed loosely so the server's lib (no DOM) compiles too.
  (globalThis as unknown as { crypto: { getRandomValues(a: Uint8Array): Uint8Array } }).crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** The form as a responder may see it: no answer key and no feedback (those reveal the answers). Points stay. */
export function publicContent(content: FormContent): FormContent {
  return {
    sections: content.sections.map((section) => ({
      ...section,
      items: section.items.map((item) =>
        item.kind === "question" && item.quiz ? { ...item, quiz: { points: item.quiz.points, answers: [] } } : item,
      ),
    })),
  };
}

/** A blank question of a type, keeping the title, description and required flag of `from` when changing type. */
export function blankQuestion(type: QuestionType, from?: Partial<Question>): Question {
  const common = {
    kind: "question" as const,
    id: from?.id ?? newId(),
    title: from?.title ?? "",
    description: from?.description,
    required: from?.required ?? false,
  };
  const keptOptions = from && "options" in from && from.options?.length ? from.options : undefined;
  const options = keptOptions ?? [{ id: newId(), label: "Option 1" }];
  switch (type) {
    case "short":
      return { ...common, type };
    case "paragraph":
      return { ...common, type };
    case "multiple_choice":
    case "checkboxes":
      return { ...common, type, options };
    case "dropdown":
      return { ...common, type, options };
    case "linear_scale":
      return { ...common, type, min: 1, max: 5 };
    case "rating":
      return { ...common, type, stars: 5 };
    case "date":
      return { ...common, type };
    case "time":
      return { ...common, type };
    case "mc_grid":
    case "checkbox_grid":
      return {
        ...common,
        type,
        rows: [{ id: newId(), label: "Row 1" }],
        columns: [{ id: newId(), label: "Column 1" }],
      };
  }
}

export function blankContent(): FormContent {
  return { sections: [{ id: newId(), title: "", items: [blankQuestion("multiple_choice")], next: "next" }] };
}
