import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import type { Question } from "@shared/xenforms/form";
import { answerToDate, answerToTime, dateToAnswer, timeToAnswer } from "../fillHelpers";
import type { FieldProps } from "./types";

type DateTimeQuestion = Extract<Question, { type: "date" | "time" }>;

/** A date (stored "YYYY-MM-DD") or a time (stored "HH:mm"). An incomplete entry is stored empty, so it reads as unanswered. */
export default function DateTimeAnswer({
  question,
  value,
  onChange,
  labelId,
  errorId,
  disabled,
}: FieldProps<DateTimeQuestion>) {
  const field = {
    size: "small" as const,
    inputProps: { "aria-labelledby": labelId, "aria-describedby": errorId },
    sx: { maxWidth: 240 },
  };
  if (question.type === "date") {
    return (
      <DatePicker
        value={answerToDate(value)}
        onChange={(d) => onChange(dateToAnswer(d) || undefined)}
        disabled={disabled}
        slotProps={{ textField: field }}
      />
    );
  }
  return (
    <TimePicker
      value={answerToTime(value)}
      onChange={(d) => onChange(timeToAnswer(d) || undefined)}
      disabled={disabled}
      ampm={false}
      slotProps={{ textField: field }}
    />
  );
}
