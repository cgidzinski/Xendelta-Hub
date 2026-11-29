import { useState } from "react";
import { Box, Button, Divider, FormControlLabel, MenuItem, Stack, Switch, TextField } from "@mui/material";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import type { Question, QuestionType, Section } from "@shared/xenforms/form";
import { LIMITS, QUESTION_TYPES, QUESTION_TYPE_LABELS, isChoice, isGradable, isGrid } from "@shared/xenforms/form";
import ChoiceEditor from "./ChoiceEditor";
import AnswerKey from "./AnswerKey";
import { GridEditor, RatingEditor, ScaleEditor, ShortEditor } from "./OtherEditors";

interface Props {
  q: Question;
  sections: Section[];
  quiz: boolean;
  onChange: (fn: (q: Question) => Question) => void;
  onType: (type: QuestionType) => void;
  /** The duplicate / delete / more buttons, drawn at the right of the footer. */
  actions: React.ReactNode;
}

/** The open question: its text, type, the type's own settings, required, and its answer key in a quiz. */
export default function QuestionEditor({ q, sections, quiz, onChange, onType, actions }: Props) {
  const [keyOpen, setKeyOpen] = useState(false);
  const gradable = quiz && isGradable(q);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          variant="filled"
          label="Question"
          value={q.title}
          onChange={(e) => onChange((x) => ({ ...x, title: e.target.value }))}
          slotProps={{ htmlInput: { maxLength: LIMITS.title } }}
          sx={{ flex: 1 }}
          autoFocus={!q.title}
        />
        <TextField
          select
          label="Type"
          value={q.type}
          onChange={(e) => onType(e.target.value as QuestionType)}
          sx={{ width: { xs: "100%", sm: 220 } }}
        >
          {QUESTION_TYPES.map((t) => (
            <MenuItem key={t} value={t}>
              {QUESTION_TYPE_LABELS[t]}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <TextField
        variant="standard"
        label="Description (optional)"
        value={q.description ?? ""}
        onChange={(e) => onChange((x) => ({ ...x, description: e.target.value || undefined }))}
        slotProps={{ htmlInput: { maxLength: LIMITS.description } }}
        multiline
      />

      {isChoice(q) && <ChoiceEditor q={q} sections={sections} onChange={onChange} />}
      {isGrid(q) && <GridEditor q={q} onChange={onChange} />}
      {q.type === "short" && <ShortEditor q={q} onChange={onChange} />}
      {q.type === "linear_scale" && <ScaleEditor q={q} onChange={onChange} />}
      {q.type === "rating" && <RatingEditor q={q} onChange={onChange} />}

      {gradable && keyOpen && <AnswerKey q={q} onChange={onChange} onDone={() => setKeyOpen(false)} />}

      <Divider />
      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexWrap: "wrap", rowGap: 1 }}>
        {gradable && !keyOpen && (
          <Button
            startIcon={<AssignmentTurnedInOutlinedIcon />}
            onClick={() => setKeyOpen(true)}
            sx={{ minHeight: 44, mr: "auto" }}
          >
            Answer key ({q.quiz?.points ?? 0} {q.quiz?.points === 1 ? "point" : "points"})
          </Button>
        )}
        <Box sx={{ flexGrow: 1 }} />
        {actions}
        <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
        <FormControlLabel
          labelPlacement="start"
          label="Required"
          control={
            <Switch checked={q.required} onChange={(e) => onChange((x) => ({ ...x, required: e.target.checked }))} />
          }
          sx={{ minHeight: 44, mr: 0 }}
        />
      </Stack>
    </Stack>
  );
}
