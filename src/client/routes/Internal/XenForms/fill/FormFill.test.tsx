import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@mui/material/styles";
import { createAppTheme } from "../../../../theme";
import ConfirmProvider from "../../../../components/ui/ConfirmProvider";
import type { FormContent } from "@shared/xenforms/form";
import FormFill, { type FillableForm } from "./FormFill";
import FormDone from "./FormDone";
import { previewResult } from "./fillHelpers";

const content: FormContent = {
  sections: [
    {
      id: "s1",
      title: "",
      next: "next",
      items: [
        { kind: "question", id: "name", type: "short", title: "Your name", required: true, rule: "email" },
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
          quiz: { points: 2, answers: ["yes"], feedback: { incorrect: "We'd love you there." } },
        },
        { kind: "text", id: "t", title: "Bring a chair", description: "If you have one." },
      ],
    },
    {
      id: "s2",
      title: "Details",
      next: "submit",
      items: [
        { kind: "question", id: "stars", type: "rating", title: "How excited are you?", required: false, stars: 5 },
      ],
    },
  ],
};

const form: FillableForm = {
  name: "Barbecue",
  description: "Saturday at ours",
  content,
  theme: { accent: "#199e70", header_file_id: null },
  pictures: {},
  settings: { show_progress: true },
};

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <ThemeProvider theme={createAppTheme("dark")}>
      <ConfirmProvider>{node}</ConfirmProvider>
    </ThemeProvider>,
  );

describe("filling in a form", () => {
  it("shows the first section only, with the header, required marks, progress and the hidden bot field", () => {
    const html = render(
      <FormFill form={form} answers={{}} onAnswersChange={() => {}} onClear={() => {}} onSubmit={() => {}} />,
    );
    expect(html).toContain("Barbecue");
    expect(html).toContain("Your name");
    expect(html).toContain('type="email"');
    expect(html).toContain("Bring a chair");
    expect(html).not.toContain("How excited are you?");
    expect(html).toContain("Page 1 of 2");
    expect(html).toContain('name="website"');
    expect(html).toContain(">Next<");
  });

  it("offers Submit instead of Next when the chosen answer skips the rest", () => {
    const html = render(
      <FormFill
        form={form}
        answers={{ come: { ids: ["no"] } }}
        onAnswersChange={() => {}}
        onClear={() => {}}
        onSubmit={() => {}}
      />,
    );
    expect(html).toContain(">Submit<");
  });

  it("works out a preview score and shows it with the form's note", () => {
    const result = previewResult(content, { come: { ids: ["no"] } });
    expect(result).toMatchObject({ score: 0, max: 2 });
    expect(result.questions[0]).toMatchObject({
      correct: false,
      feedback: "We'd love you there.",
      correct_answer: "Yes",
    });
    const html = render(<FormDone accent="#199e70" formName="Barbecue" result={result} />);
    expect(html).toContain("of 2 points");
    expect(html).toContain("We&#x27;d love you there.");
    expect(html).toContain("Correct answer:");
  });

  it("offers the private link to come back with", () => {
    const html = render(
      <FormDone accent="#199e70" formName="Barbecue" privateLink="https://hub.example/f/t?r=1&amp;k=2" canEdit />,
    );
    expect(html).toContain("Keep this link to change your answers later.");
  });
});
