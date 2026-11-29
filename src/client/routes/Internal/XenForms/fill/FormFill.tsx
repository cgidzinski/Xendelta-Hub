import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  LinearProgress,
  Stack,
  ThemeProvider,
  Typography,
  createTheme,
  type Theme,
} from "@mui/material";
import { visuallyHidden } from "@mui/utils";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import type { Pictures } from "../../../../hooks/xenforms/useXenForms";
import { type Answer, type Answers, nextSection, sectionErrors } from "@shared/xenforms/answers";
import type { FormContent } from "@shared/xenforms/form";
import FormHeaderCard from "./FormHeaderCard";
import FormItemView, { questionDomId } from "./FormItemView";
import { progressPercent } from "./fillHelpers";

/** What filling a form needs to know about it: the same shape for the public form and the editor's preview. */
export interface FillableForm {
  name: string;
  description: string;
  content: FormContent;
  theme: { accent: string; header_file_id: string | null };
  pictures: Pictures;
  settings: { show_progress: boolean };
}

interface Props {
  form: FillableForm;
  answers: Answers;
  onAnswersChange: (answers: Answers) => void;
  onClear: () => void;
  /** Sends the answers (and the hidden field bots fill in). The page shows what comes back. */
  onSubmit: (answers: Answers, website: string) => void;
  submitting?: boolean;
  /** Why sending failed, shown by the buttons. */
  submitError?: string | null;
  /** Per-question messages from the server when it turned the answers down; shown on those questions. */
  serverErrors?: Record<string, string>;
  /** Under the title: who is answering, and that * marks a required question. */
  intro?: ReactNode;
  submitLabel?: string;
}

/** The form's colour becomes the page's primary colour, so buttons, radios and checkboxes all wear it. */
const accentTheme = (accent: string) => (outer: Theme) =>
  createTheme(outer, { palette: { primary: outer.palette.augmentColor({ color: { main: accent } }) } });

/**
 * Filling in a form, one section at a time. Next follows the form's branching (an answer can skip ahead), Back retraces
 * the sections actually visited, and a section can't be left with a wrong or missing required answer.
 */
export default function FormFill(props: Props) {
  const {
    form,
    answers,
    onAnswersChange,
    onClear,
    onSubmit,
    submitting,
    submitError,
    serverErrors,
    intro,
    submitLabel,
  } = props;
  const confirm = useConfirm();
  const sections = form.content.sections;
  const [trail, setTrail] = useState<number[]>([0]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [website, setWebsite] = useState("");
  const at = Math.min(trail[trail.length - 1] ?? 0, sections.length - 1);
  const section = sections[at];
  const next = nextSection(form.content, at, answers);
  const theme = useMemo(() => accentTheme(form.theme.accent), [form.theme.accent]);

  // The server turned answers down (the page's own checks normally catch these first): show each message on its
  // question, and go back to the page with the first one if it was on an earlier page.
  useEffect(() => {
    if (!serverErrors || !Object.keys(serverErrors).length) return;
    setErrors(serverErrors);
    const page = sections.findIndex((s) => s.items.some((i) => serverErrors[i.id]));
    setTrail((visited) => {
      const back = visited.indexOf(page);
      return back >= 0 ? visited.slice(0, back + 1) : visited;
    });
  }, [serverErrors, sections]);

  const setAnswer = (id: string, value: Answer | undefined) => {
    const copy = { ...answers };
    if (value === undefined) delete copy[id];
    else copy[id] = value;
    onAnswersChange(copy);
    if (errors[id]) {
      const rest = { ...errors };
      delete rest[id];
      setErrors(rest);
    }
  };

  const check = () => {
    const found = sectionErrors(form.content, at, answers);
    setErrors(found);
    const first = section.items.find((i) => found[i.id]);
    if (first) {
      const el = document.getElementById(questionDomId(first.id));
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (!check()) return;
    if (next === "submit") {
      onSubmit(answers, website);
      return;
    }
    setTrail([...trail, next]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goBack = () => {
    setErrors({});
    setTrail(trail.slice(0, -1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clear = async () => {
    const ok = await confirm({
      title: "Clear the form?",
      message: "Every answer you've given on every page is removed. This can't be undone.",
      confirmLabel: "Clear form",
      destructive: true,
    });
    if (!ok) return;
    onClear();
    setErrors({});
    setTrail([0]);
  };

  const pages = sections.length;
  const showProgress = form.settings.show_progress && pages > 1;

  return (
    <ThemeProvider theme={theme}>
      <Stack spacing={1.5} component="form" noValidate onSubmit={(e) => (e.preventDefault(), goNext())}>
        <FormHeaderCard
          name={form.name}
          description={form.description}
          accent={form.theme.accent}
          headerFileId={form.theme.header_file_id}
          pictures={form.pictures}
          footer={intro}
        />

        {at > 0 && (section.title || section.description) && (
          <Card sx={{ ...cardSx, overflow: "hidden" }}>
            <Box sx={{ bgcolor: "primary.main", color: "primary.contrastText", px: 2, py: 0.75 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Section {at + 1} of {pages}
              </Typography>
            </Box>
            <Box sx={{ p: { xs: 2, sm: 3 } }}>
              {section.title && <Typography variant="h6">{section.title}</Typography>}
              {section.description && (
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line", mt: 0.5 }}>
                  {section.description}
                </Typography>
              )}
            </Box>
          </Card>
        )}

        {section.items.map((item) => (
          <FormItemView
            key={item.id}
            item={item}
            value={answers[item.id]}
            onChange={(v) => setAnswer(item.id, v)}
            error={errors[item.id]}
            pictures={form.pictures}
            disabled={submitting}
          />
        ))}

        {/* People never see this field; a bot that fills it in is quietly turned away. */}
        <Box sx={visuallyHidden} aria-hidden>
          <label htmlFor="xf-website">Leave this empty</label>
          <input
            id="xf-website"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </Box>

        {submitError && <Alert severity="error">{submitError}</Alert>}

        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ flexWrap: "wrap", rowGap: 1.5, pt: 0.5 }}>
          {trail.length > 1 && (
            <Button variant="outlined" color="inherit" onClick={goBack} disabled={submitting}>
              Back
            </Button>
          )}
          <Button type="submit" variant="contained" disabled={submitting} sx={{ minWidth: 112 }}>
            {next === "submit" ? (submitting ? "Sending…" : (submitLabel ?? "Submit")) : "Next"}
          </Button>
          {showProgress && (
            <Stack direction="row" alignItems="center" spacing={1} sx={{ flex: "1 1 160px", minWidth: 0 }}>
              <LinearProgress
                variant="determinate"
                value={progressPercent(next === "submit" ? pages : at + 1, pages)}
                aria-label="Progress"
                sx={{ flex: 1, height: 6, borderRadius: 999 }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                Page {at + 1} of {pages}
              </Typography>
            </Stack>
          )}
          <Box sx={{ flexGrow: showProgress ? 0 : 1 }} />
          <Button color="inherit" onClick={clear} disabled={submitting}>
            Clear form
          </Button>
        </Stack>
      </Stack>
    </ThemeProvider>
  );
}
