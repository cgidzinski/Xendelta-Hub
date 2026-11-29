import { Box, Checkbox, FormControlLabel, Radio, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import type { GridAnswer as Grid } from "@shared/xenforms/answers";
import type { GridQuestion } from "@shared/xenforms/form";
import type { FieldProps } from "./types";

const asGrid = (v: unknown): Grid =>
  v && typeof v === "object" && !Array.isArray(v) && !("ids" in (v as object)) ? (v as Grid) : {};

/**
 * Multiple-choice grid (one per row) and checkbox grid (any per row). A table on wider screens; on a phone each row is
 * its own labelled group of choices, so nothing scrolls sideways.
 */
export default function GridAnswer({
  question,
  value,
  onChange,
  labelId,
  errorId,
  disabled,
}: FieldProps<GridQuestion>) {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("sm"));
  const grid = asGrid(value);
  const single = question.type === "mc_grid";

  const pick = (row: string, col: string, on: boolean) => {
    const current = grid[row] ?? [];
    const nextRow = single ? (on ? [col] : []) : on ? [...current, col] : current.filter((c) => c !== col);
    const next: Grid = { ...grid, [row]: nextRow };
    if (!nextRow.length) delete next[row];
    onChange(Object.keys(next).length ? next : undefined);
  };

  const control = (rowId: string, rowLabel: string, col: { id: string; label: string }) => {
    const checked = (grid[rowId] ?? []).includes(col.id);
    const props = {
      checked,
      disabled,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => pick(rowId, col.id, e.target.checked),
      inputProps: { "aria-label": `${rowLabel}: ${col.label}` },
    };
    return single ? <Radio name={`${question.id}-${rowId}`} {...props} /> : <Checkbox {...props} />;
  };

  if (narrow) {
    return (
      <Stack spacing={2} aria-labelledby={labelId} aria-describedby={errorId} role="group">
        {question.rows.map((row) => (
          <Box key={row.id} role={single ? "radiogroup" : "group"} aria-label={row.label}>
            <Typography variant="subtitle2">{row.label}</Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1 }}>
              {question.columns.map((col) => (
                <FormControlLabel
                  key={col.id}
                  control={control(row.id, row.label, col)}
                  label={col.label}
                  sx={{ minHeight: 44 }}
                />
              ))}
            </Box>
          </Box>
        ))}
      </Stack>
    );
  }

  return (
    <Box role="group" aria-labelledby={labelId} aria-describedby={errorId} sx={{ overflowX: "auto" }}>
      <Box
        component="table"
        sx={{ borderCollapse: "collapse", minWidth: "100%", "& th, & td": { px: 1, py: 0.5, textAlign: "center" } }}
      >
        <thead>
          <tr>
            <td />
            {question.columns.map((col) => (
              <Typography key={col.id} component="th" scope="col" variant="body2" color="text.secondary">
                {col.label}
              </Typography>
            ))}
          </tr>
        </thead>
        <tbody>
          {question.rows.map((row) => (
            <Box key={row.id} component="tr" sx={{ borderTop: 1, borderColor: "divider" }}>
              <Typography component="th" scope="row" variant="body2" sx={{ textAlign: "left !important" }}>
                {row.label}
              </Typography>
              {question.columns.map((col) => (
                <td key={col.id}>{control(row.id, row.label, col)}</td>
              ))}
            </Box>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
