import { useState, type ReactNode } from "react";
import { Box, Button, Card, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import type { QuizResult } from "../../../../hooks/xenforms/useXenForms";

/** The score as a ring with the points in the middle, like a dial. */
function ScoreRing({ result }: { result: QuizResult }) {
  const pct = result.max ? Math.round((result.score / result.max) * 100) : 0;
  return (
    <Box
      role="img"
      aria-label={`Score: ${result.score} of ${result.max} points`}
      sx={{ position: "relative", width: 132, height: 132 }}
    >
      <CircularProgress
        variant="determinate"
        value={100}
        size={132}
        thickness={4}
        sx={{ color: "action.hover", position: "absolute", top: 0, left: 0 }}
      />
      <CircularProgress
        variant="determinate"
        value={pct}
        size={132}
        thickness={4}
        sx={{ position: "absolute", top: 0, left: 0 }}
      />
      <Stack alignItems="center" justifyContent="center" sx={{ position: "absolute", inset: 0 }}>
        <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
          {result.score}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          of {result.max} points
        </Typography>
      </Stack>
    </Box>
  );
}

/** Each marked question: right or wrong, the points, the form's note for it, and the right answer when shown. */
export function QuizAnswers({ result }: { result: QuizResult }) {
  return (
    <Stack spacing={1.5}>
      <Typography
        variant="caption"
        sx={{ fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, color: "text.secondary" }}
      >
        Your answers
      </Typography>
      {result.questions.map((q) => (
        <Card key={q.id} sx={{ ...cardSx, p: 2 }}>
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <Typography variant="body2" sx={{ flex: 1 }}>
              {q.title || "Untitled question"}
            </Typography>
            <Typography
              variant="caption"
              sx={{ fontWeight: 600, whiteSpace: "nowrap", color: q.correct ? "success.main" : "error.main" }}
            >
              {q.points} / {q.max}
            </Typography>
          </Stack>
          <Stack
            direction="row"
            spacing={0.75}
            alignItems="center"
            sx={{ mt: 0.5, color: q.correct ? "success.main" : "error.main" }}
          >
            {q.correct ? <CheckIcon fontSize="small" /> : <CloseIcon fontSize="small" />}
            <Typography variant="body2">{q.correct ? "Correct" : "Not quite"}</Typography>
          </Stack>
          {(q.feedback || q.correct_answer) && (
            <Box sx={{ mt: 1, bgcolor: "action.hover", borderRadius: 1.5, px: 1.5, py: 1 }}>
              {q.correct_answer && (
                <Typography variant="body2">
                  Correct answer: <strong>{q.correct_answer}</strong>
                </Typography>
              )}
              {q.feedback && (
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
                  {q.feedback}
                </Typography>
              )}
            </Box>
          )}
        </Card>
      ))}
    </Stack>
  );
}

/** The private link a responder keeps, with a copy button that falls back to selecting the text. */
function PrivateLink({ link, reason }: { link: string; reason: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      (document.getElementById("xf-private-link") as HTMLInputElement | null)?.select();
    }
  };
  return (
    <Box sx={{ width: "100%" }}>
      <Typography variant="body2" sx={{ mb: 1 }}>
        {reason}
      </Typography>
      <Stack direction="row" spacing={1}>
        <TextField
          id="xf-private-link"
          size="small"
          value={link}
          fullWidth
          slotProps={{
            htmlInput: {
              readOnly: true,
              "aria-label": "Your private link",
              onFocus: (e: React.FocusEvent<HTMLInputElement>) => e.target.select(),
            },
          }}
        />
        <Button variant="outlined" onClick={copy} startIcon={<ContentCopyIcon />} sx={{ whiteSpace: "nowrap" }}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
        Anyone with this link can see your answers, so keep it to yourself.
      </Typography>
    </Box>
  );
}

interface Props {
  accent: string;
  formName: string;
  confirmation?: string | null;
  result?: QuizResult | null;
  /** The quiz holds scores back until its owner releases them. */
  scoreLater?: boolean;
  privateLink?: string | null;
  canEdit?: boolean;
  onEdit?: () => void;
  onAnother?: () => void;
  /** Shown below: what everyone answered, when the form shares it. */
  children?: ReactNode;
}

/** After sending: thanks, the score when there is one, and ways to come back or answer again. */
export default function FormDone(props: Props) {
  const { accent, formName, confirmation, result, scoreLater, privateLink, canEdit, onEdit, onAnother, children } =
    props;
  const reason = canEdit
    ? "Keep this link to change your answers later."
    : "Keep this link to see your score when it is released.";
  return (
    <Stack spacing={1.5}>
      <Card sx={{ ...cardSx, borderTop: 8, borderTopColor: accent, p: { xs: 2.5, sm: 4 } }}>
        <Stack
          spacing={1.5}
          alignItems={result ? "center" : "flex-start"}
          sx={{ textAlign: result ? "center" : "left" }}
        >
          <Typography variant="body2" color="text.secondary">
            {formName}
          </Typography>
          {result ? (
            <ScoreRing result={result} />
          ) : (
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                bgcolor: "action.hover",
                display: "grid",
                placeItems: "center",
              }}
            >
              <CheckIcon sx={{ fontSize: 28, color: "success.main" }} />
            </Box>
          )}
          <Typography variant="h5" component="h1">
            Thanks, we've got your answers
          </Typography>
          {confirmation && (
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
              {confirmation}
            </Typography>
          )}
          {result && (
            <Typography variant="body2" color="text.secondary">
              You got {result.questions.filter((q) => q.correct).length} of {result.questions.length} questions right.
            </Typography>
          )}
          {scoreLater && !result && (
            <Typography variant="body2" color="text.secondary">
              Your score will be shown once the form's owner releases it.
            </Typography>
          )}
          {privateLink && <PrivateLink link={privateLink} reason={reason} />}
          <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
            {canEdit && onEdit && <Button onClick={onEdit}>Edit your response</Button>}
            {onAnother && <Button onClick={onAnother}>Submit another response</Button>}
          </Stack>
        </Stack>
      </Card>
      {result && result.questions.length > 0 && <QuizAnswers result={result} />}
      {children}
    </Stack>
  );
}
