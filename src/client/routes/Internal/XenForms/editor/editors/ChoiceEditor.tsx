import { Box, Button, IconButton, MenuItem, Stack, TextField, Tooltip } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import CheckBoxOutlineBlankIcon from "@mui/icons-material/CheckBoxOutlineBlank";
import type { GoTo, Question, Section } from "@shared/xenforms/form";
import { LIMITS } from "@shared/xenforms/form";
import { addOption, removeOption, setOther, updateOption } from "../formDraft";

type Choice = Extract<Question, { options: unknown }>;

interface Props {
  q: Choice;
  sections: Section[];
  onChange: (fn: (q: Question) => Question) => void;
}

/** Where people go after picking an option, in words. */
export function goToLabel(goTo: GoTo | undefined, sections: Section[]): string {
  if (!goTo || goTo === "next") return "Continue to the next section";
  if (goTo === "submit") return "Submit the form";
  const index = sections.findIndex((s) => s.id === goTo);
  return index >= 0 ? `Go to section ${index + 1}${sections[index].title ? ` (${sections[index].title})` : ""}` : "";
}

/** The options of a multiple-choice, checkboxes or dropdown question, each with where it sends people. */
export default function ChoiceEditor({ q, sections, onChange }: Props) {
  // Jumping by answer works for one-answer questions in a form with more than one section.
  const branches = sections.length > 1 && (q.type === "multiple_choice" || q.type === "dropdown");
  const Marker = q.type === "checkboxes" ? CheckBoxOutlineBlankIcon : RadioButtonUncheckedIcon;

  return (
    <Stack spacing={1}>
      {q.options.map((o, n) => (
        <Stack
          key={o.id}
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ flexWrap: { xs: "wrap", sm: "nowrap" } }}
        >
          {q.type === "dropdown" ? (
            <Box sx={{ width: 24, textAlign: "right", color: "text.secondary", typography: "body2" }}>{n + 1}.</Box>
          ) : (
            <Marker sx={{ color: "text.secondary" }} />
          )}
          <TextField
            variant="standard"
            value={o.label}
            onChange={(e) => onChange((x) => updateOption(x, o.id, { label: e.target.value }))}
            slotProps={{ htmlInput: { "aria-label": `Option ${n + 1}`, maxLength: LIMITS.label } }}
            sx={{ flex: "1 1 160px", minWidth: 0 }}
          />
          {branches && (
            <TextField
              select
              size="small"
              label="Then"
              value={o.goTo ?? "next"}
              onChange={(e) => onChange((x) => updateOption(x, o.id, { goTo: e.target.value as GoTo }))}
              sx={{ flex: "0 1 240px", minWidth: 180 }}
            >
              <MenuItem value="next">{goToLabel("next", sections)}</MenuItem>
              {sections.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {goToLabel(s.id, sections)}
                </MenuItem>
              ))}
              <MenuItem value="submit">{goToLabel("submit", sections)}</MenuItem>
            </TextField>
          )}
          <Tooltip title="Remove option">
            <span>
              <IconButton
                aria-label={`Remove option ${n + 1}`}
                disabled={q.options.length <= 1}
                onClick={() => onChange((x) => removeOption(x, o.id))}
                sx={{ width: 44, height: 44 }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      ))}
      {q.type !== "dropdown" && "other" in q && q.other && (
        <Stack direction="row" spacing={1} alignItems="center">
          <Marker sx={{ color: "text.secondary" }} />
          <Box sx={{ flex: 1, color: "text.secondary", typography: "body1" }}>Other…</Box>
          <IconButton
            aria-label="Remove the Other option"
            onClick={() => onChange((x) => setOther(x, false))}
            sx={{ width: 44, height: 44 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      )}
      <Stack direction="row" spacing={1} alignItems="center">
        <Button
          onClick={() => onChange(addOption)}
          disabled={q.options.length >= LIMITS.options}
          sx={{ minHeight: 44 }}
        >
          Add option
        </Button>
        {q.type !== "dropdown" && !("other" in q && q.other) && (
          <Button onClick={() => onChange((x) => setOther(x, true))} sx={{ minHeight: 44 }}>
            Add “Other”
          </Button>
        )}
      </Stack>
    </Stack>
  );
}
