import { type FormContent, type Question, blankContent, newId } from "./form";

// Starting points on the New form row. Each call makes fresh ids, so two forms from one template never share them.

export const TEMPLATE_KEYS = ["blank", "rsvp", "feedback", "quiz", "signup"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

export const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  blank: "Blank form",
  rsvp: "Event RSVP",
  feedback: "Feedback survey",
  quiz: "Quiz",
  signup: "Sign-up sheet",
};

const options = (...labels: string[]) => labels.map((label) => ({ id: newId(), label }));

function single(title: string, items: Question[]): FormContent {
  return { sections: [{ id: newId(), title, items, next: "next" }] };
}

export function templateFor(key: TemplateKey): {
  title: string;
  description: string;
  content: FormContent;
  quiz: boolean;
} {
  switch (key) {
    case "blank":
      return { title: "Untitled form", description: "", content: blankContent(), quiz: false };
    case "rsvp": {
      const yes = { id: newId(), label: "Yes" };
      const no = { id: newId(), label: "No", goTo: "submit" as const };
      const details = newId();
      return {
        title: "Event RSVP",
        description: "Let us know if you can make it.",
        quiz: false,
        content: {
          sections: [
            {
              id: newId(),
              title: "",
              next: "next",
              items: [
                { kind: "question", id: newId(), type: "short", title: "Your name", required: true },
                {
                  kind: "question",
                  id: newId(),
                  type: "multiple_choice",
                  title: "Can you make it?",
                  required: true,
                  options: [yes, no, { id: newId(), label: "Maybe" }],
                },
              ],
            },
            {
              id: details,
              title: "Details",
              next: "submit",
              items: [
                {
                  kind: "question",
                  id: newId(),
                  type: "linear_scale",
                  title: "How many people are coming with you?",
                  required: false,
                  min: 0,
                  max: 5,
                },
                {
                  kind: "question",
                  id: newId(),
                  type: "paragraph",
                  title: "Any food allergies or diet needs?",
                  required: false,
                },
              ],
            },
          ],
        },
      };
    }
    case "feedback":
      return {
        title: "Feedback survey",
        description: "Tell us how it went. It takes a minute.",
        quiz: false,
        content: single("", [
          {
            kind: "question",
            id: newId(),
            type: "rating",
            title: "How would you rate it overall?",
            required: true,
            stars: 5,
          },
          {
            kind: "question",
            id: newId(),
            type: "linear_scale",
            title: "How likely are you to recommend it to a friend?",
            required: false,
            min: 0,
            max: 10,
            minLabel: "Not likely",
            maxLabel: "Very likely",
          },
          {
            kind: "question",
            id: newId(),
            type: "paragraph",
            title: "What should we do differently?",
            required: false,
          },
        ]),
      };
    case "quiz": {
      const right = { id: newId(), label: "Paris" };
      return {
        title: "Quiz",
        description: "You'll see your score at the end.",
        quiz: true,
        content: single("", [
          {
            kind: "question",
            id: newId(),
            type: "multiple_choice",
            title: "What is the capital of France?",
            required: true,
            options: [right, ...options("Lyon", "Marseille")],
            quiz: { points: 1, answers: [right.id], feedback: { incorrect: "It's Paris." } },
          },
        ]),
      };
    }
    case "signup":
      return {
        title: "Sign-up sheet",
        description: "",
        quiz: false,
        content: single("", [
          { kind: "question", id: newId(), type: "short", title: "Name", required: true },
          { kind: "question", id: newId(), type: "short", title: "Email", required: true, rule: "email" },
          {
            kind: "question",
            id: newId(),
            type: "checkboxes",
            title: "Which days can you help?",
            required: false,
            options: options("Saturday", "Sunday"),
          },
        ]),
      };
  }
}
