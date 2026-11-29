import { useEffect, useMemo, useState } from "react";
import { Box, Card, Chip, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { format } from "date-fns";
import { useSnackbar } from "notistack";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { useDeleteFormResponse, useFormResponses, type XenFormDetail } from "../../../../hooks/xenforms/useXenForms";
import { questionsOf } from "@shared/xenforms/form";
import { formatAnswer } from "@shared/xenforms/summary";

/** One response at a time, newest first, with a pager. */
export default function IndividualView({ form, canEdit }: { form: XenFormDetail; canEdit: boolean }) {
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useFormResponses(form._id);
  const remove = useDeleteFormResponse(form._id);
  const confirm = useConfirm();
  const { enqueueSnackbar } = useSnackbar();
  const [index, setIndex] = useState(0);
  const responses = useMemo(() => data?.pages.flatMap((p) => p.responses) ?? [], [data]);
  const total = data?.pages[0]?.total ?? responses.length;
  const questions = useMemo(() => questionsOf(form.content), [form.content]);

  // Near the end of what is loaded: fetch the next page, so Next never waits on a dead end.
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && index >= responses.length - 2) void fetchNextPage();
  }, [index, responses.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  useEffect(() => {
    if (index > 0 && index >= responses.length) setIndex(Math.max(0, responses.length - 1));
  }, [index, responses.length]);

  if (isLoading) return <ListSkeleton rows={4} height={88} />;
  const r = responses[index];
  if (!r) return null;

  const del = async () => {
    const ok = await confirm({ title: "Delete this response?", message: "Its answers are removed for good." });
    if (!ok) return;
    remove.mutate(r._id, {
      onSuccess: () => enqueueSnackbar("Response deleted", { variant: "success" }),
      onError: (e: any) => enqueueSnackbar(e?.message ?? "Couldn't delete it", { variant: "error" }),
    });
  };

  return (
    <Stack spacing={2}>
      <Card
        variant="outlined"
        sx={{ ...cardSx, px: 1, py: 0.5, display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}
      >
        <IconButton
          aria-label="Previous response"
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
          sx={{ width: 44, height: 44 }}
        >
          <ChevronLeftIcon />
        </IconButton>
        <Typography variant="body2">
          <strong>{index + 1}</strong> of {total}
        </Typography>
        <IconButton
          aria-label="Next response"
          disabled={index >= responses.length - 1}
          onClick={() => setIndex(index + 1)}
          sx={{ width: 44, height: 44 }}
        >
          <ChevronRightIcon />
        </IconButton>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, textAlign: "right", px: 1 }}>
          {format(new Date(r.submitted_at), "EEE d MMM, HH:mm")} · {r.respondent ?? "Anonymous"}
        </Typography>
        {canEdit && (
          <Tooltip title="Delete response">
            <IconButton
              aria-label="Delete response"
              onClick={del}
              disabled={remove.isPending}
              sx={{ width: 44, height: 44 }}
            >
              <DeleteOutlineIcon />
            </IconButton>
          </Tooltip>
        )}
      </Card>

      {r.score !== null && (
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="h6" component="p">
            {r.score} / {r.max_score}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            points
          </Typography>
          {!r.released && <Chip size="small" variant="outlined" color="warning" label="Not released" />}
        </Stack>
      )}

      {questions.map((q) => {
        const text = formatAnswer(q, r.answers[q.id]);
        return (
          <Card key={q.id} variant="outlined" sx={{ ...cardSx, p: { xs: 2, sm: 2.5 } }}>
            <Typography variant="body2" color="text.secondary">
              {q.title || "Untitled question"}
            </Typography>
            <Box sx={{ mt: 0.75, wordBreak: "break-word" }}>
              {text ? (
                <Typography>{text}</Typography>
              ) : (
                <Typography color="text.secondary" sx={{ fontStyle: "italic" }}>
                  No answer
                </Typography>
              )}
            </Box>
          </Card>
        );
      })}
    </Stack>
  );
}
