import {
  Box,
  Checkbox,
  FormControl,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  Stack,
  TextField,
} from "@mui/material";
import type { ChoiceAnswer as Choice } from "@shared/xenforms/answers";
import type { ChoiceQuestion } from "@shared/xenforms/form";
import type { FieldProps } from "./types";

const OTHER = "__other__";

const asChoice = (v: unknown): Choice =>
  v && typeof v === "object" && Array.isArray((v as Choice).ids) ? (v as Choice) : { ids: [] };

/** Multiple choice (radios), checkboxes and dropdown, with an "Other" answer where the question offers one. */
export default function ChoiceAnswer({
  question,
  value,
  onChange,
  labelId,
  errorId,
  disabled,
}: FieldProps<ChoiceQuestion>) {
  const current = asChoice(value);
  const hasOther = question.type !== "dropdown" && !!question.other;
  const otherOn = current.other !== undefined;
  const set = (next: Choice) => onChange(next.ids.length || next.other !== undefined ? next : undefined);

  if (question.type === "dropdown") {
    return (
      <FormControl size="small" sx={{ minWidth: 240, maxWidth: "100%" }} disabled={disabled}>
        <Select
          value={current.ids[0] ?? ""}
          displayEmpty
          onChange={(e) => set({ ids: e.target.value ? [String(e.target.value)] : [] })}
          inputProps={{ "aria-labelledby": labelId, "aria-describedby": errorId }}
        >
          <MenuItem value="">
            <em>Choose</em>
          </MenuItem>
          {question.options.map((o) => (
            <MenuItem key={o.id} value={o.id}>
              {o.label || "Untitled option"}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    );
  }

  const otherText = (
    <TextField
      variant="standard"
      size="small"
      placeholder="Other"
      value={current.other ?? ""}
      disabled={disabled || !otherOn}
      onChange={(e) =>
        set(
          question.type === "multiple_choice"
            ? { ids: [], other: e.target.value }
            : { ...current, other: e.target.value },
        )
      }
      slotProps={{ htmlInput: { "aria-label": "Other answer" } }}
      sx={{ flex: 1, minWidth: 160 }}
    />
  );

  if (question.type === "multiple_choice") {
    const selected = otherOn ? OTHER : (current.ids[0] ?? "");
    return (
      <RadioGroup
        aria-labelledby={labelId}
        aria-describedby={errorId}
        value={selected}
        onChange={(e) =>
          set(e.target.value === OTHER ? { ids: [], other: current.other ?? "" } : { ids: [e.target.value] })
        }
      >
        {question.options.map((o) => (
          <FormControlLabel
            key={o.id}
            value={o.id}
            control={<Radio />}
            label={o.label || "Untitled option"}
            disabled={disabled}
            sx={{ minHeight: 44 }}
          />
        ))}
        {hasOther && (
          <Stack direction="row" alignItems="center" sx={{ minHeight: 44 }}>
            <FormControlLabel value={OTHER} control={<Radio />} label="Other:" disabled={disabled} sx={{ mr: 1 }} />
            {otherText}
          </Stack>
        )}
      </RadioGroup>
    );
  }

  const toggle = (id: string, on: boolean) =>
    set({ ...current, ids: on ? [...current.ids, id] : current.ids.filter((x) => x !== id) });
  return (
    <Box
      role="group"
      aria-labelledby={labelId}
      aria-describedby={errorId}
      sx={{ display: "flex", flexDirection: "column" }}
    >
      {question.options.map((o) => (
        <FormControlLabel
          key={o.id}
          control={<Checkbox checked={current.ids.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />}
          label={o.label || "Untitled option"}
          disabled={disabled}
          sx={{ minHeight: 44 }}
        />
      ))}
      {hasOther && (
        <Stack direction="row" alignItems="center" sx={{ minHeight: 44 }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={otherOn}
                onChange={(e) => set(e.target.checked ? { ...current, other: "" } : { ids: current.ids })}
              />
            }
            label="Other:"
            disabled={disabled}
            sx={{ mr: 1 }}
          />
          {otherText}
        </Stack>
      )}
    </Box>
  );
}
