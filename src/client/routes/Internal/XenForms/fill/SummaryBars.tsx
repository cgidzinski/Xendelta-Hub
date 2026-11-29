import { Box, Card, LinearProgress, Stack, Typography } from "@mui/material";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import type { FormSummary, QuestionSummary } from "@shared/xenforms/summary";

function Bar({ label, count, total }: { label: string; count: number; total: number }) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr) 72px",
        gap: 1.5,
        alignItems: "center",
      }}
    >
      <Typography variant="body2" noWrap title={label}>
        {label}
      </Typography>
      <LinearProgress
        variant="determinate"
        value={pct}
        aria-label={`${label}: ${pct}%`}
        sx={{ height: 12, borderRadius: 1 }}
      />
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}
      >
        {count} · {pct}%
      </Typography>
    </Box>
  );
}

function QuestionBars({ q }: { q: QuestionSummary }) {
  const body = () => {
    switch (q.kind) {
      case "choice":
        return q.counts.map((c) => (
          <Bar key={c.id} label={c.label || "Untitled option"} count={c.count} total={q.answered} />
        ));
      case "scale":
        return q.counts.map((c) => <Bar key={c.value} label={String(c.value)} count={c.count} total={q.answered} />);
      case "grid":
        return q.rows.map((row) => (
          <Box key={row.id}>
            <Typography variant="subtitle2">{row.label}</Typography>
            <Stack spacing={0.75} sx={{ mt: 0.5 }}>
              {q.columns.map((col, i) => (
                <Bar key={col.id} label={col.label} count={row.counts[i]} total={q.answered} />
              ))}
            </Stack>
          </Box>
        ));
      case "text":
        return q.samples.slice(0, 10).map((s, i) => (
          <Typography key={i} variant="body2" sx={{ bgcolor: "action.hover", borderRadius: 1.5, px: 1.5, py: 1 }}>
            {s}
          </Typography>
        ));
    }
  };
  return (
    <Card sx={{ ...cardSx, p: { xs: 2, sm: 3 } }}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500 }}>
        {q.title}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
        {q.answered} {q.answered === 1 ? "answer" : "answers"}
      </Typography>
      <Stack spacing={1}>{body()}</Stack>
    </Card>
  );
}

/** What everyone answered, for forms that share their results with the people who fill them in. */
export default function SummaryBars({ summary }: { summary: FormSummary }) {
  return (
    <Stack spacing={1.5}>
      <Typography variant="h6" component="h2">
        What people answered · {summary.responses} {summary.responses === 1 ? "response" : "responses"}
      </Typography>
      {summary.questions.map((q) => (
        <QuestionBars key={q.id} q={q} />
      ))}
    </Stack>
  );
}
