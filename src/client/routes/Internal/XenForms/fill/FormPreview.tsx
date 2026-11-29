import { useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Box, Button } from "@mui/material";
import PageContainer from "../../../../components/ui/PageContainer";
import DetailSkeleton from "../../../../components/ui/DetailSkeleton";
import { useTitle } from "../../../../hooks/useTitle";
import { useXenForm, type QuizResult } from "../../../../hooks/xenforms/useXenForms";
import FormFill from "./FormFill";
import FormDone from "./FormDone";
import { useFillDraft } from "./useFillDraft";
import { previewResult } from "./fillHelpers";

/** The form as people will see it, from the editor. Answers stay on this page and are never saved. */
export default function FormPreview() {
  const { id } = useParams<{ id: string }>();
  const { data: form, isLoading, isError } = useXenForm(id);
  const { answers, setAnswers, clear } = useFillDraft(null);
  const [done, setDone] = useState<QuizResult | null | false>(false);
  const [round, setRound] = useState(0);
  useTitle(form ? `Preview: ${form.name} - XenForms` : "Preview - XenForms");

  if (isLoading) {
    return (
      <PageContainer width="narrow">
        <DetailSkeleton />
      </PageContainer>
    );
  }
  if (isError || !form) {
    return (
      <PageContainer width="narrow">
        <Alert severity="error">This form doesn't exist, or you're no longer in it.</Alert>
      </PageContainer>
    );
  }

  const again = () => {
    clear();
    setDone(false);
    setRound(round + 1);
  };

  return (
    <PageContainer width="narrow">
      <Alert
        severity="info"
        sx={{ mb: 2 }}
        action={
          <Button color="inherit" size="small" component={RouterLink} to={`/internal/xenforms/${form._id}`}>
            Back to editor
          </Button>
        }
      >
        Preview. Answers you give here aren't saved.
      </Alert>
      <Box sx={{ maxWidth: 720, mx: "auto" }}>
        {done === false ? (
          <FormFill
            key={round}
            form={form}
            answers={answers}
            onAnswersChange={setAnswers}
            onClear={clear}
            onSubmit={(a) => setDone(form.quiz.enabled ? previewResult(form.content, a) : null)}
            intro={
              <Box component="span" sx={{ typography: "body2", color: "error.main" }}>
                * Required
              </Box>
            }
          />
        ) : (
          <FormDone
            accent={form.theme.accent}
            formName={form.name}
            confirmation={form.settings.confirmation || null}
            result={done}
            onAnother={again}
          />
        )}
      </Box>
    </PageContainer>
  );
}
