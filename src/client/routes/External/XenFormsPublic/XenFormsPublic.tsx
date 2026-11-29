import { useState, type ReactNode } from "react";
import { Link as RouterLink, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, Card, CircularProgress, Container, Stack, Typography } from "@mui/material";
import { useAuth } from "../../../contexts/AuthContext";
import { useTitle } from "../../../hooks/useTitle";
import type { ApiError } from "../../../config/api";
import { cardSx } from "../../../components/ui/surfaceStyles";
import { rememberReturnTo } from "../../../utils/returnTo";
import {
  useFormLinkAccess,
  usePublicForm,
  usePublicSummary,
  useSubmitForm,
  type PublicXenForm,
  type SubmitResult,
} from "../../../hooks/xenforms/useXenForms";
import PublicJoinCard from "../components/PublicJoinCard";
import FormFill from "../../Internal/XenForms/fill/FormFill";
import FormDone from "../../Internal/XenForms/fill/FormDone";
import FormHeaderCard from "../../Internal/XenForms/fill/FormHeaderCard";
import SummaryBars from "../../Internal/XenForms/fill/SummaryBars";
import { useFillDraft } from "../../Internal/XenForms/fill/useFillDraft";
import { draftKey, privateLink } from "../../Internal/XenForms/fill/fillHelpers";
import OwnResponse from "./OwnResponse";
import RequiredNote from "./intro";

const GONE = "This link doesn't work anymore. Ask the person who shared it for a new one.";

function Frame({ children }: { children: ReactNode }) {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 2, sm: 5 } }}>
      <Box sx={{ maxWidth: 720, mx: "auto" }}>{children}</Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ textAlign: "center", mt: 3 }}>
        Made with XenForms. Never give your password in a form.
      </Typography>
    </Container>
  );
}

/** What a failed send means for the person filling it in. */
function sendError(error: unknown): string | null {
  if (!error) return null;
  const e = error as ApiError;
  if (e.status === 409) return "You've already answered this form.";
  if (e.status === 401) return "Sign in to answer this form.";
  if (e.status === 429) return "Too many responses from here. Wait a few minutes and try again.";
  return e.message || "Your answers couldn't be sent. Check your connection and try again.";
}

function SignInGate({ form }: { form: PublicXenForm }) {
  const navigate = useNavigate();
  const go = (path: string) => {
    rememberReturnTo(`${window.location.pathname}${window.location.search}`);
    navigate(path);
  };
  return (
    <Stack spacing={1.5}>
      <FormHeaderCard
        name={form.name}
        description={form.description}
        accent={form.theme.accent}
        headerFileId={form.theme.header_file_id}
        pictures={form.pictures}
      />
      <Card sx={{ ...cardSx, p: { xs: 2, sm: 3 } }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>
          Sign in to answer
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
          {form.settings.one_per_person
            ? "This form asks people to sign in so that each person answers once."
            : "This form asks people to sign in, so the person who made it knows who answered."}
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" onClick={() => go("/login")}>
            Sign in
          </Button>
          <Button variant="outlined" onClick={() => go("/signup")}>
            Create an account
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}

/** A form opened from its link: fill it in, see the thanks (and a score), or come back through a private link. */
export default function XenFormsPublic() {
  const { token = "" } = useParams<{ token: string }>();
  const [params] = useSearchParams();
  const responseId = params.get("r") ?? undefined;
  const editToken = params.get("k") ?? undefined;
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { data: form, isLoading, isError } = usePublicForm(token);
  const access = useFormLinkAccess(token, isAuthenticated);
  const draft = useFillDraft(draftKey(token));
  const submit = useSubmitForm(token);
  const [done, setDone] = useState<SubmitResult | null>(null);
  const [round, setRound] = useState(0);
  const summary = usePublicSummary(token, !!done && !!form?.settings.show_summary);
  useTitle(form ? `${form.name} - XenForms` : "XenForms");

  if (isLoading || authLoading) {
    return (
      <Frame>
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress />
        </Box>
      </Frame>
    );
  }
  if (isError || !form) {
    return (
      <Frame>
        <Alert severity="error">{GONE}</Alert>
      </Frame>
    );
  }

  const memberBanner = access.data?.member && access.data.form_id && (
    <Alert
      severity="info"
      sx={{ mb: 1.5 }}
      action={
        <Button color="inherit" size="small" component={RouterLink} to={`/internal/xenforms/${access.data.form_id}`}>
          Open editor
        </Button>
      }
    >
      You can edit this form.
    </Alert>
  );

  const body = () => {
    if (responseId && editToken) {
      return <OwnResponse form={form} token={token} responseId={responseId} editToken={editToken} />;
    }
    if (done) {
      const link =
        done.edit_token && done.response_id
          ? privateLink(window.location.origin, token, done.response_id, done.edit_token)
          : null;
      return (
        <FormDone
          accent={form.theme.accent}
          formName={form.name}
          confirmation={done.confirmation}
          result={done.result}
          scoreLater={form.quiz.enabled && !done.result}
          privateLink={link}
          canEdit={form.settings.allow_edit && !!link}
          onEdit={link ? () => window.location.assign(link) : undefined}
          onAnother={
            form.settings.one_per_person
              ? undefined
              : () => {
                  setDone(null);
                  setRound(round + 1);
                }
          }
        >
          {summary.data && <SummaryBars summary={summary.data} />}
        </FormDone>
      );
    }
    if (form.closed_reason) {
      return (
        <Stack spacing={1.5}>
          <FormHeaderCard
            name={form.name}
            description={form.description}
            accent={form.theme.accent}
            headerFileId={form.theme.header_file_id}
            pictures={form.pictures}
          />
          <Alert severity="info">{form.closed_reason}</Alert>
        </Stack>
      );
    }
    if (form.settings.require_sign_in && !isAuthenticated) return <SignInGate form={form} />;
    return (
      <FormFill
        key={round}
        form={form}
        answers={draft.answers}
        onAnswersChange={draft.setAnswers}
        onClear={draft.clear}
        submitting={submit.isPending}
        submitError={sendError(submit.error)}
        serverErrors={(submit.error as ApiError | null)?.fieldErrors}
        intro={
          <RequiredNote
            who={
              isAuthenticated && user ? `Signed in as ${user.username}.` : "Not signed in. Your answers are anonymous."
            }
          />
        }
        onSubmit={(answers, website) =>
          submit.mutate(
            { answers, ...(website ? { website } : {}) },
            {
              onSuccess: (result) => {
                draft.clear();
                setDone(result);
                window.scrollTo({ top: 0 });
              },
            },
          )
        }
      />
    );
  };

  return (
    <Frame>
      {memberBanner}
      {body()}
      <PublicJoinCard app="xenforms" />
    </Frame>
  );
}
