import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  Card,
  CardActionArea,
  Chip,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import QuizOutlinedIcon from "@mui/icons-material/QuizOutlined";
import PersonAddAltOutlinedIcon from "@mui/icons-material/PersonAddAltOutlined";
import { formatDistanceToNow } from "date-fns";
import { useSnackbar } from "notistack";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import SectionLabel from "../../../components/ui/SectionLabel";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import { cardSx } from "../../../components/ui/surfaceStyles";
import { CHART_COLORS } from "../../../components/ui/chartColors";
import { useTitle } from "../../../hooks/useTitle";
import { useCreateXenForm, useXenForms, type XenFormRow } from "../../../hooks/xenforms/useXenForms";
import { TEMPLATE_LABELS, type TemplateKey } from "@shared/xenforms/templates";

type Filter = "all" | "mine" | "shared";

const TEMPLATES: Array<{ key: TemplateKey; icon: typeof AddIcon; color?: string }> = [
  { key: "blank", icon: AddIcon },
  { key: "rsvp", icon: EventAvailableOutlinedIcon, color: CHART_COLORS[2] },
  { key: "feedback", icon: StarBorderIcon, color: CHART_COLORS[1] },
  { key: "quiz", icon: QuizOutlinedIcon, color: CHART_COLORS[6] },
  { key: "signup", icon: PersonAddAltOutlinedIcon, color: CHART_COLORS[3] },
];

/** Accepting, closed or not shared yet: what someone with the link would find. */
function status(form: XenFormRow): { label: string; color: "success" | "default" | "warning" } {
  if (!form.shared) return { label: "Not shared", color: "warning" };
  if (form.closed) return { label: "Closed", color: "default" };
  return { label: "Accepting", color: "success" };
}

function meta(form: XenFormRow): string {
  const parts: string[] = [];
  if (form.last_response_at) {
    parts.push(`Last response ${formatDistanceToNow(new Date(form.last_response_at), { addSuffix: true })}`);
  } else parts.push("No responses yet");
  if (form.my_role !== "owner") parts.push(form.my_role === "editor" ? "shared with you" : "you can see answers");
  return parts.join(" · ");
}

function FormCard({ form }: { form: XenFormRow }) {
  const s = status(form);
  return (
    <Card variant="outlined" sx={{ ...cardSx, overflow: "hidden" }}>
      <CardActionArea component={RouterLink} to={`/internal/xenforms/${form._id}`} sx={{ height: "100%" }}>
        <Box sx={{ height: 8, bgcolor: form.accent }} />
        <Stack spacing={1.25} sx={{ p: 2 }}>
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <Typography variant="subtitle1" sx={{ fontWeight: 600, flex: 1, lineHeight: 1.3, wordBreak: "break-word" }}>
              {form.name}
            </Typography>
            <Chip size="small" variant="outlined" color={s.color} label={s.label} />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {meta(form)}
          </Typography>
          <Stack
            direction="row"
            alignItems="baseline"
            spacing={1}
            sx={{ pt: 0.75, borderTop: 1, borderColor: "divider" }}
          >
            <Typography variant="h6" component="span">
              {form.response_count}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {form.response_count === 1 ? "response" : "responses"}
            </Typography>
          </Stack>
        </Stack>
      </CardActionArea>
    </Card>
  );
}

function FormRowItem({ form }: { form: XenFormRow }) {
  const s = status(form);
  return (
    <CardActionArea
      component={RouterLink}
      to={`/internal/xenforms/${form._id}`}
      sx={{
        display: "flex",
        alignItems: "stretch",
        gap: 1.5,
        px: 2,
        py: 1.75,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box sx={{ width: 6, borderRadius: 1, bgcolor: form.accent, flexShrink: 0 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 500 }}>
          {form.name}
        </Typography>
        <Typography variant="body2" color={s.color === "success" ? "success.main" : "text.secondary"}>
          {s.label}
        </Typography>
      </Box>
      <Typography variant="h6" component="span" sx={{ alignSelf: "center" }}>
        {form.response_count}
      </Typography>
    </CardActionArea>
  );
}

/** Every form the person is in, with templates to start a new one. */
export default function FormsList() {
  useTitle("XenForms");
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { data: forms, isLoading } = useXenForms();
  const create = useCreateXenForm();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const start = (template: TemplateKey) =>
    create.mutate(template, {
      onSuccess: (form) => navigate(`/internal/xenforms/${form._id}`),
      onError: (e: any) => enqueueSnackbar(e?.message ?? "Couldn't create the form", { variant: "error" }),
    });

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (forms ?? []).filter(
      (f) =>
        (filter === "all" || (filter === "mine" ? f.my_role === "owner" : f.my_role !== "owner")) &&
        (!q || f.name.toLowerCase().includes(q)),
    );
  }, [forms, query, filter]);

  return (
    <PageContainer>
      <PageHeader
        title="Forms"
        subtitle="Ask questions, share a link, and see the answers come in."
        actions={
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => start("blank")}
            disabled={create.isPending}
          >
            New form
          </Button>
        }
      />

      <SectionLabel>Start from a template</SectionLabel>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(5, minmax(0, 1fr))" },
          gap: 1.5,
          mb: 4,
        }}
      >
        {TEMPLATES.map(({ key, icon: Icon, color }) => (
          <Card key={key} variant="outlined" sx={{ ...cardSx, ...(key === "blank" ? { borderStyle: "dashed" } : {}) }}>
            <CardActionArea
              onClick={() => start(key)}
              disabled={create.isPending}
              sx={{ p: 2, minHeight: 88, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1.5 }}
            >
              <Icon sx={{ color: color ?? "primary.main" }} />
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {TEMPLATE_LABELS[key]}
              </Typography>
            </CardActionArea>
          </Card>
        ))}
      </Box>

      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1.5, flexWrap: "wrap", rowGap: 1.5 }}>
        <SectionLabel sx={{ mb: 0, flex: 1 }}>Your forms</SectionLabel>
        <TextField
          size="small"
          placeholder="Search forms"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{
            htmlInput: { "aria-label": "Search forms" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
          sx={{ width: { xs: "100%", sm: 240 } }}
        />
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filter}
          onChange={(_, v: Filter | null) => v && setFilter(v)}
          aria-label="Which forms"
        >
          <ToggleButton value="all">All</ToggleButton>
          <ToggleButton value="mine">Mine</ToggleButton>
          <ToggleButton value="shared">Shared with me</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {isLoading ? (
        <ListSkeleton rows={6} height={150} columns={{ xs: 1, sm: 2, md: 3 }} />
      ) : !forms?.length ? (
        <EmptyState
          icon={<AssignmentOutlinedIcon />}
          title="No forms yet"
          description="Make one from scratch or start from a template above."
          action={
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => start("blank")}>
              New form
            </Button>
          }
        />
      ) : !shown.length ? (
        <EmptyState title="Nothing matches" description="Try another search or show all forms." />
      ) : isPhone ? (
        <Card variant="outlined" sx={{ ...cardSx, overflow: "hidden" }}>
          {shown.map((f) => (
            <FormRowItem key={f._id} form={f} />
          ))}
        </Card>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" },
            gap: 2,
          }}
        >
          {shown.map((f) => (
            <FormCard key={f._id} form={f} />
          ))}
        </Box>
      )}
    </PageContainer>
  );
}
