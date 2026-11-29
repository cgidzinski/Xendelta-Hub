import { useState } from "react";
import { Alert, Box, CircularProgress, Stack } from "@mui/material";
import type { ApiError } from "../../../config/api";
import {
  useEditOwnResponse,
  useOwnResponse,
  type PublicXenForm,
  type QuizResult,
} from "../../../hooks/xenforms/useXenForms";
import FormFill from "../../Internal/XenForms/fill/FormFill";
import FormDone from "../../Internal/XenForms/fill/FormDone";
import FormHeaderCard from "../../Internal/XenForms/fill/FormHeaderCard";
import { useFillDraft } from "../../Internal/XenForms/fill/useFillDraft";
import type { Answers } from "@shared/xenforms/answers";
import RequiredNote from "./intro";

interface Props {
  form: PublicXenForm;
  token: string;
  responseId: string;
  editToken: string;
}

function EditAnswers(
  props: Props & { initial: Answers; onSaved: (result: QuizResult | null) => void; onCancel: () => void },
) {
  const { form, token, responseId, editToken, initial, onSaved } = props;
  const { answers, setAnswers, clear } = useFillDraft(null, initial);
  const save = useEditOwnResponse(token, responseId);
  return (
    <FormFill
      form={form}
      answers={answers}
      onAnswersChange={setAnswers}
      onClear={clear}
      submitting={save.isPending}
      submitError={save.error ? (save.error as ApiError).message : null}
      serverErrors={(save.error as ApiError | null)?.fieldErrors}
      submitLabel="Save changes"
      intro={<RequiredNote who="You're changing the answers you sent." />}
      onSubmit={(a) => save.mutate({ answers: a, edit_token: editToken }, { onSuccess: (r) => onSaved(r.result) })}
    />
  );
}

/** Someone back through their private link: their score once released, and a way to change their answers if allowed. */
export default function OwnResponse(props: Props) {
  const { form, token, responseId, editToken } = props;
  const { data, isLoading, isError } = useOwnResponse(token, responseId, editToken);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  if (isLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress />
      </Box>
    );
  }
  if (isError || !data) {
    return (
      <Stack spacing={1.5}>
        <FormHeaderCard
          name={form.name}
          accent={form.theme.accent}
          headerFileId={form.theme.header_file_id}
          pictures={form.pictures}
        />
        <Alert severity="error">This link to your answers doesn't work anymore.</Alert>
      </Stack>
    );
  }

  if (editing && data.can_edit) {
    return (
      <EditAnswers
        {...props}
        initial={data.answers}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          setSaved(true);
        }}
      />
    );
  }

  return (
    <Stack spacing={1.5}>
      {saved && <Alert severity="success">Your changes are saved.</Alert>}
      <FormDone
        accent={form.theme.accent}
        formName={form.name}
        result={data.result}
        scoreLater={form.quiz.enabled && !data.result}
        canEdit={data.can_edit}
        onEdit={() => setEditing(true)}
      />
    </Stack>
  );
}
