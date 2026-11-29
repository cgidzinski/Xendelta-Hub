import { Alert, Button, Card, Stack, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { useFormSummary, useReleaseScores, type XenFormDetail } from "../../../../hooks/xenforms/useXenForms";
import type { QuestionSummary } from "@shared/xenforms/summary";
import { ChoiceChart, GridChart, ScaleChart, ScoreChart, TextAnswers } from "./SummaryCharts";

function QuestionCard({ q }: { q: QuestionSummary }) {
  return (
    <Card variant="outlined" sx={{ ...cardSx, p: { xs: 2, sm: 3 } }}>
      <Stack spacing={1.5}>
        <div>
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500 }}>
            {q.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {q.answered} {q.answered === 1 ? "answer" : "answers"}
          </Typography>
        </div>
        {q.answered === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No answers to this question yet.
          </Typography>
        ) : q.kind === "choice" ? (
          <ChoiceChart q={q} />
        ) : q.kind === "scale" ? (
          <ScaleChart q={q} />
        ) : q.kind === "grid" ? (
          <GridChart q={q} />
        ) : (
          <TextAnswers answers={q.samples} total={q.answered} />
        )}
      </Stack>
    </Card>
  );
}

/** Every question's answers at a glance, plus quiz scores and the release banner. */
export default function SummaryView({ form, canEdit }: { form: XenFormDetail; canEdit: boolean }) {
  const { data, isLoading } = useFormSummary(form._id);
  const release = useReleaseScores(form._id);
  const { enqueueSnackbar } = useSnackbar();

  if (isLoading || !data) return <ListSkeleton rows={3} height={200} />;
  const { summary, unreleased } = data;

  return (
    <Stack spacing={2}>
      {form.quiz.enabled && form.quiz.release === "later" && unreleased > 0 && (
        <Alert
          severity="warning"
          variant="outlined"
          action={
            canEdit && (
              <Button
                color="inherit"
                disabled={release.isPending}
                onClick={() =>
                  release.mutate(undefined, {
                    onSuccess: (r) =>
                      enqueueSnackbar(`Released ${r.released} ${r.released === 1 ? "score" : "scores"}`, {
                        variant: "success",
                      }),
                    onError: (e: any) => enqueueSnackbar(e?.message ?? "Couldn't release scores", { variant: "error" }),
                  })
                }
              >
                Release
              </Button>
            )
          }
        >
          {unreleased} {unreleased === 1 ? "score is" : "scores are"} hidden until you release them.
        </Alert>
      )}
      {form.quiz.enabled && summary.scores && summary.scores.length > 0 && (
        <Card variant="outlined" sx={{ ...cardSx, p: { xs: 2, sm: 3 } }}>
          <Stack spacing={1}>
            <Stack direction="row" alignItems="baseline" spacing={2}>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500, flex: 1 }}>
                Scores
              </Typography>
              {summary.averageScore != null && (
                <Typography variant="body2" color="text.secondary">
                  Average <strong>{summary.averageScore.toFixed(1)}</strong>
                  {summary.maxScore ? ` of ${summary.maxScore}` : ""}
                </Typography>
              )}
            </Stack>
            <ScoreChart scores={summary.scores} />
          </Stack>
        </Card>
      )}
      {summary.questions.map((q) => (
        <QuestionCard key={q.id} q={q} />
      ))}
    </Stack>
  );
}
