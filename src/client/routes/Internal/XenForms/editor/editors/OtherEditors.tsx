import { Box, Button, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import type { Question } from "@shared/xenforms/form";
import { LIMITS } from "@shared/xenforms/form";
import { addLine, removeLine, renameLine } from "../formDraft";

type Edit = (fn: (q: Question) => Question) => void;

/** Short answer: what kind of answer to accept. */
export function ShortEditor({ q, onChange }: { q: Extract<Question, { type: "short" }>; onChange: Edit }) {
  return (
    <TextField
      select
      size="small"
      label="Accept"
      value={q.rule ?? "any"}
      onChange={(e) => onChange((x) => ({ ...x, rule: e.target.value as "any" }))}
      sx={{ maxWidth: 260 }}
    >
      <MenuItem value="any">Any text</MenuItem>
      <MenuItem value="email">An email address</MenuItem>
      <MenuItem value="number">A number</MenuItem>
      <MenuItem value="url">A web link</MenuItem>
    </TextField>
  );
}

/** Linear scale: from 0 or 1 up to 2–10, with words at each end. */
export function ScaleEditor({ q, onChange }: { q: Extract<Question, { type: "linear_scale" }>; onChange: Edit }) {
  const set = (patch: Partial<typeof q>) => onChange((x) => ({ ...x, ...patch }) as Question);
  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} alignItems="center">
        <TextField
          select
          size="small"
          label="From"
          value={q.min}
          onChange={(e) => set({ min: Number(e.target.value) as 0 | 1 })}
        >
          <MenuItem value={0}>0</MenuItem>
          <MenuItem value={1}>1</MenuItem>
        </TextField>
        <Typography color="text.secondary">to</Typography>
        <TextField select size="small" label="To" value={q.max} onChange={(e) => set({ max: Number(e.target.value) })}>
          {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => (
            <MenuItem key={n} value={n}>
              {n}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          size="small"
          label={`Label for ${q.min} (optional)`}
          value={q.minLabel ?? ""}
          onChange={(e) => set({ minLabel: e.target.value || undefined })}
          slotProps={{ htmlInput: { maxLength: LIMITS.label } }}
          fullWidth
        />
        <TextField
          size="small"
          label={`Label for ${q.max} (optional)`}
          value={q.maxLabel ?? ""}
          onChange={(e) => set({ maxLabel: e.target.value || undefined })}
          slotProps={{ htmlInput: { maxLength: LIMITS.label } }}
          fullWidth
        />
      </Stack>
    </Stack>
  );
}

/** Rating: how many stars. */
export function RatingEditor({ q, onChange }: { q: Extract<Question, { type: "rating" }>; onChange: Edit }) {
  return (
    <TextField
      select
      size="small"
      label="Stars"
      value={q.stars}
      onChange={(e) => onChange((x) => ({ ...x, stars: Number(e.target.value) }) as Question)}
      sx={{ width: 120 }}
    >
      {Array.from({ length: 8 }, (_, i) => i + 3).map((n) => (
        <MenuItem key={n} value={n}>
          {n}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Grids: the rows (questions) and columns (choices). */
export function GridEditor({ q, onChange }: { q: Extract<Question, { rows: unknown }>; onChange: Edit }) {
  const list = (which: "rows" | "columns") => (
    <Box sx={{ flex: "1 1 220px", minWidth: 0 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        {which === "rows" ? "Rows" : "Columns"}
      </Typography>
      <Stack spacing={0.5}>
        {q[which].map((line, n) => (
          <Stack key={line.id} direction="row" alignItems="center" spacing={1}>
            <TextField
              variant="standard"
              value={line.label}
              onChange={(e) => onChange((x) => renameLine(x, which, line.id, e.target.value))}
              slotProps={{
                htmlInput: { "aria-label": `${which === "rows" ? "Row" : "Column"} ${n + 1}`, maxLength: LIMITS.label },
              }}
              fullWidth
            />
            <IconButton
              aria-label={`Remove ${which === "rows" ? "row" : "column"} ${n + 1}`}
              disabled={q[which].length <= 1}
              onClick={() => onChange((x) => removeLine(x, which, line.id))}
              sx={{ width: 44, height: 44 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        ))}
      </Stack>
      <Button
        onClick={() => onChange((x) => addLine(x, which))}
        disabled={q[which].length >= LIMITS.gridLines}
        sx={{ mt: 0.5, minHeight: 44 }}
      >
        {which === "rows" ? "Add row" : "Add column"}
      </Button>
    </Box>
  );
  return (
    <Stack direction="row" spacing={3} sx={{ flexWrap: "wrap", rowGap: 2 }}>
      {list("rows")}
      {list("columns")}
    </Stack>
  );
}
