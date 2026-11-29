import type { Answer } from "@shared/xenforms/answers";

/** What every field renderer gets: its answer, a way to change it, and the ids that tie it to its title and error. */
export interface FieldProps<Q> {
  question: Q;
  value: Answer | undefined;
  onChange: (value: Answer | undefined) => void;
  /** The question title's id, for aria-labelledby. */
  labelId: string;
  /** The error message's id when there is one, for aria-describedby. */
  errorId?: string;
  disabled?: boolean;
}
