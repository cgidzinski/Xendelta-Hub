import { useEffect, useState } from "react";
import { Alert, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { useSnackbar } from "notistack";
import SectionCard from "../../../../components/ui/SectionCard";
import { useUpdateXenForm, type FormUpdate } from "../../../../hooks/xenforms/useXenForms";
import { useFormEditor } from "../FormEditor";
import SettingRow from "./SettingRow";
import AccentPicker from "./AccentPicker";
import DangerZone from "./DangerZone";

/** How the form takes responses, quiz marking and its look. Each change saves on its own. */
export default function SettingsTab() {
  const { form, canEdit } = useFormEditor();
  const { enqueueSnackbar } = useSnackbar();
  const update = useUpdateXenForm(form._id);
  const s = form.settings;
  const quiz = form.quiz;
  const [maxText, setMaxText] = useState(s.max_responses ? String(s.max_responses) : "");
  const [confirmation, setConfirmation] = useState(s.confirmation ?? "");

  // Another tab or person changed them: show the saved values.
  useEffect(() => setMaxText(s.max_responses ? String(s.max_responses) : ""), [s.max_responses]);
  useEffect(() => setConfirmation(s.confirmation ?? ""), [s.confirmation]);

  const save = (change: FormUpdate) =>
    update.mutate(change, {
      onSuccess: () => enqueueSnackbar("Saved", { variant: "success" }),
      onError: (e: any) => enqueueSnackbar(e?.message ?? "Couldn't save that", { variant: "error" }),
    });
  const setting = (change: NonNullable<FormUpdate["settings"]>) => save({ settings: change });

  const saveMax = () => {
    const n = maxText.trim() ? Number(maxText) : null;
    if (n !== null && (!Number.isInteger(n) || n < 1)) {
      enqueueSnackbar("Enter a whole number of responses, 1 or more", { variant: "warning" });
      return;
    }
    if (n !== (s.max_responses ?? null)) setting({ max_responses: n });
  };

  const off = !canEdit;

  return (
    <Stack spacing={2}>
      {off && (
        <Alert severity="info">You can see this form's answers. Only its owner and editors can change settings.</Alert>
      )}

      <SectionCard title="Responses" description="Who can answer, and when the form closes.">
        <Stack spacing={0.5}>
          <SettingRow
            title="Accepting responses"
            help="Turn off to close the form now."
            checked={s.accepting}
            disabled={off}
            onChange={(v) => setting({ accepting: v })}
          />
          <SettingRow
            title="Ask people to sign in"
            help="Only hub members can answer, and you see who answered."
            checked={s.require_sign_in}
            disabled={off}
            onChange={(v) => setting({ require_sign_in: v })}
          />
          <SettingRow
            title="One response per person"
            help="Each person answers once. People will need to sign in."
            checked={s.one_per_person}
            disabled={off}
            onChange={(v) => setting({ one_per_person: v })}
          />
          <SettingRow
            title="Let people change their answers"
            help="They get a private link to change what they sent."
            checked={s.allow_edit}
            disabled={off}
            onChange={(v) => setting({ allow_edit: v })}
          />
          <SettingRow
            title="Show everyone a summary of the answers"
            help="After they submit, people see the charts."
            checked={s.show_summary}
            disabled={off}
            onChange={(v) => setting({ show_summary: v })}
          />
          <SettingRow
            title="Show a progress bar"
            help="For forms with more than one section."
            checked={s.show_progress}
            disabled={off}
            onChange={(v) => setting({ show_progress: v })}
          />
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <DateTimePicker
            label="Stop accepting on"
            value={s.close_at ? new Date(s.close_at) : null}
            disabled={off}
            onAccept={(d) => setting({ close_at: d ? d.toISOString() : null })}
            slotProps={{ textField: { fullWidth: true }, field: { clearable: true } }}
          />
          <TextField
            label="Or after this many responses"
            value={maxText}
            disabled={off}
            fullWidth
            onChange={(e) => setMaxText(e.target.value.replace(/\D/g, ""))}
            onBlur={saveMax}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
            helperText="Leave empty for no limit"
          />
        </Stack>
        <TextField
          label="Message after submitting"
          value={confirmation}
          disabled={off}
          fullWidth
          multiline
          minRows={2}
          onChange={(e) => setConfirmation(e.target.value.slice(0, 500))}
          onBlur={() => confirmation !== (s.confirmation ?? "") && setting({ confirmation })}
          helperText="Shown under “Thanks, we've got your answers”."
        />
      </SectionCard>

      <SectionCard title="Quiz" description="Give questions points and an answer key. Scores are worked out for you.">
        <SettingRow
          title="Make this a quiz"
          help="Set the right answers and points on each question."
          checked={quiz.enabled}
          disabled={off}
          onChange={(v) => save({ quiz: { enabled: v } })}
        />
        {quiz.enabled && (
          <Stack spacing={1}>
            <TextField
              select
              label="When people see their score"
              value={quiz.release}
              disabled={off}
              onChange={(e) => save({ quiz: { release: e.target.value as "immediately" | "later" } })}
              fullWidth
            >
              <MenuItem value="immediately">As soon as they submit</MenuItem>
              <MenuItem value="later">When you release scores</MenuItem>
            </TextField>
            {quiz.release === "later" && (
              <Typography variant="body2" color="text.secondary">
                People get a private link to come back for their score. Release scores from the Responses tab.
              </Typography>
            )}
            <SettingRow
              title="Show the right answers"
              help="With their score, people see what they got wrong and the right answer."
              checked={quiz.show_correct}
              disabled={off}
              onChange={(v) => save({ quiz: { show_correct: v } })}
            />
          </Stack>
        )}
      </SectionCard>

      <SectionCard title="Look" description="The form's colour, on its header, buttons and charts.">
        <AccentPicker value={form.theme.accent} disabled={off} onChange={(accent) => save({ theme: { accent } })} />
      </SectionCard>

      <DangerZone form={form} />
    </Stack>
  );
}
