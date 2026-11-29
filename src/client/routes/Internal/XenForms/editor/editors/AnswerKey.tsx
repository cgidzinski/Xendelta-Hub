import { Box, Button, Checkbox, FormControlLabel, Radio, Stack, TextField, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import type { Question } from "@shared/xenforms/form";
import { LIMITS, isChoice } from "@shared/xenforms/form";
import { setAcceptedAnswers, setFeedback, setPoints, toggleCorrect } from "../formDraft";

interface Props {
  q: Question;
  onChange: (fn: (q: Question) => Question) => void;
  onDone: () => void;
}

/** A quiz question's answer key: its points, the right answers, and a note for people who get it right or wrong. */
export default function AnswerKey({ q, onChange, onDone }: Props) {
  const quiz = q.quiz ?? { points: 1, answers: [] };
  return (
    <Box
      sx={(theme) => ({
        border: 1,
        borderColor: "primary.main",
        borderRadius: 2,
        p: 2,
        bgcolor: alpha(theme.palette.primary.main, 0.06),
      })}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
        <AssignmentTurnedInOutlinedIcon color="primary" fontSize="small" />
        <Typography variant="subtitle2" color="primary" sx={{ flexGrow: 1 }}>
          Answer key
        </Typography>
        <TextField
          size="small"
          type="number"
          label="Points"
          value={quiz.points}
          onChange={(e) => onChange((x) => setPoints(x, Number(e.target.value)))}
          slotProps={{ htmlInput: { min: 0, max: 100 } }}
          sx={{ width: 96 }}
        />
      </Stack>

      {isChoice(q) ? (
        <Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            {q.type === "checkboxes" ? "Tick every right answer." : "Choose the right answer."}
          </Typography>
          {q.options.map((o) => {
            const right = quiz.answers.includes(o.id);
            const Control = q.type === "checkboxes" ? Checkbox : Radio;
            return (
              <FormControlLabel
                key={o.id}
                control={<Control checked={right} onChange={() => onChange((x) => toggleCorrect(x, o.id))} />}
                label={o.label || "Untitled option"}
                sx={{ minHeight: 44, color: right ? "success.main" : undefined }}
              />
            );
          })}
        </Stack>
      ) : (
        <TextField
          label="Accepted answers"
          helperText="One per line. Capitals and extra spaces don't matter."
          multiline
          minRows={2}
          defaultValue={quiz.answers.join("\n")}
          onChange={(e) => onChange((x) => setAcceptedAnswers(x, e.target.value))}
          fullWidth
        />
      )}

      <Stack spacing={2} sx={{ mt: 2 }}>
        <TextField
          size="small"
          label="Note for a right answer (optional)"
          value={quiz.feedback?.correct ?? ""}
          onChange={(e) => onChange((x) => setFeedback(x, "correct", e.target.value))}
          slotProps={{ htmlInput: { maxLength: LIMITS.feedback } }}
          fullWidth
        />
        <TextField
          size="small"
          label="Note for a wrong answer (optional)"
          value={quiz.feedback?.incorrect ?? ""}
          onChange={(e) => onChange((x) => setFeedback(x, "incorrect", e.target.value))}
          slotProps={{ htmlInput: { maxLength: LIMITS.feedback } }}
          fullWidth
        />
      </Stack>

      <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2 }}>
        <Button variant="contained" onClick={onDone}>
          Done
        </Button>
      </Box>
    </Box>
  );
}
