import { TextField } from "@mui/material";
import type { Question } from "@shared/xenforms/form";
import type { FieldProps } from "./types";

type TextQuestion = Extract<Question, { type: "short" | "paragraph" }>;

const INPUT_TYPE = { any: "text", email: "email", number: "text", url: "url" } as const;

/** Short answer (one line, with the keyboard for an email, number or link) and paragraph. */
export default function TextAnswer({
  question,
  value,
  onChange,
  labelId,
  errorId,
  disabled,
}: FieldProps<TextQuestion>) {
  const rule = question.type === "short" ? (question.rule ?? "any") : "any";
  return (
    <TextField
      variant="standard"
      placeholder="Your answer"
      fullWidth
      multiline={question.type === "paragraph"}
      minRows={question.type === "paragraph" ? 2 : undefined}
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      type={INPUT_TYPE[rule]}
      slotProps={{
        htmlInput: {
          "aria-labelledby": labelId,
          "aria-describedby": errorId,
          inputMode: rule === "number" ? "decimal" : undefined,
          maxLength: 10_000,
        },
      }}
      sx={{ maxWidth: question.type === "short" ? 480 : undefined }}
    />
  );
}
