import { useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_COLORS, MAGNITUDE_COLOR, chartColorAt } from "../../../../components/ui/chartColors";
import { chartTheme } from "../../../../components/ui/chartTheme";
import type { QuestionSummary } from "@shared/xenforms/summary";

type Of<K extends QuestionSummary["kind"]> = Extract<QuestionSummary, { kind: K }>;

const pct = (count: number, of: number) => (of ? `${Math.round((count / of) * 100)}%` : "0%");

/** Choices: one bar per option, one hue (it compares amounts), each labelled with its count and share. */
export function ChoiceChart({ q }: { q: Of<"choice"> }) {
  const { axis, grid, cursor, tooltipStyle, labelFill } = chartTheme(useTheme());
  const data = q.counts.map((c) => ({
    name: c.label || "Untitled option",
    count: c.count,
    label: `${c.count} · ${pct(c.count, q.answered)}`,
  }));
  return (
    <Stack spacing={1}>
      <Box sx={{ width: "100%", height: data.length * 40 + 16 }}>
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 96, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke={grid} />
            <XAxis type="number" allowDecimals={false} hide />
            <YAxis type="category" dataKey="name" width={140} tick={axis} tickLine={false} axisLine={false} />
            <Tooltip cursor={cursor} {...tooltipStyle} />
            <Bar dataKey="count" name="Answers" fill={MAGNITUDE_COLOR} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList dataKey="label" position="right" fill={labelFill} fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Box>
      {q.other.length > 0 && <TextAnswers answers={q.other} heading={`"Other" answers (${q.other.length})`} />}
    </Stack>
  );
}

/** Scales and ratings: how many picked each value, with the average. */
export function ScaleChart({ q }: { q: Of<"scale"> }) {
  const { axis, grid, cursor, tooltipStyle } = chartTheme(useTheme());
  return (
    <Stack spacing={1}>
      {q.average !== null && (
        <Typography variant="body2" color="text.secondary">
          Average <strong>{q.average.toFixed(1)}</strong>
        </Typography>
      )}
      <Box sx={{ width: "100%", height: 180 }}>
        <ResponsiveContainer>
          <BarChart data={q.counts} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
            <CartesianGrid vertical={false} stroke={grid} />
            <XAxis dataKey="value" tick={axis} tickLine={false} axisLine={{ stroke: grid }} />
            <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
            <Tooltip cursor={cursor} {...tooltipStyle} />
            <Bar
              dataKey="count"
              name="Answers"
              fill={MAGNITUDE_COLOR}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Stack>
  );
}

/** Grids: a stacked bar per row, one colour per column. */
export function GridChart({ q }: { q: Of<"grid"> }) {
  const { axis, grid, cursor, tooltipStyle } = chartTheme(useTheme());
  const data = q.rows.map((r) => {
    const row: Record<string, string | number> = { name: r.label || "Untitled row" };
    q.columns.forEach((c, i) => (row[c.id] = r.counts[i]));
    return row;
  });
  return (
    <Box sx={{ width: "100%", height: q.rows.length * 40 + 56 }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke={grid} />
          <XAxis type="number" allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={140} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip cursor={cursor} {...tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {q.columns.map((c, i) => (
            <Bar
              key={c.id}
              dataKey={c.id}
              name={c.label || "Untitled column"}
              stackId="grid"
              fill={chartColorAt(i)}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}

/** Quiz totals: how many people got each score. */
export function ScoreChart({ scores }: { scores: { score: number; count: number }[] }) {
  const { axis, grid, cursor, tooltipStyle } = chartTheme(useTheme());
  return (
    <Box sx={{ width: "100%", height: 180 }}>
      <ResponsiveContainer>
        <BarChart data={scores} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis dataKey="score" tick={axis} tickLine={false} axisLine={{ stroke: grid }} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip cursor={cursor} {...tooltipStyle} labelFormatter={(v) => `Score ${v}`} />
          <Bar dataKey="count" name="People" fill={CHART_COLORS[6]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </Box>
  );
}

const PREVIEW = 5;

/** Written answers, latest first: a few, then the rest on request. */
export function TextAnswers({ answers, heading, total }: { answers: string[]; heading?: string; total?: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? answers : answers.slice(0, PREVIEW);
  return (
    <Stack spacing={1}>
      {heading && (
        <Typography variant="body2" color="text.secondary">
          {heading}
        </Typography>
      )}
      {shown.map((a, i) => (
        <Box key={i} sx={{ bgcolor: "action.hover", borderRadius: 1.5, px: 1.75, py: 1.25, wordBreak: "break-word" }}>
          <Typography variant="body2">{a}</Typography>
        </Box>
      ))}
      {!all && answers.length > PREVIEW && (
        <Button onClick={() => setAll(true)} sx={{ alignSelf: "flex-start" }}>
          Show all {answers.length}
        </Button>
      )}
      {all && total !== undefined && total > answers.length && (
        <Typography variant="caption" color="text.secondary">
          The latest {answers.length} are shown. Download the CSV for all {total}.
        </Typography>
      )}
    </Stack>
  );
}
