import { Box, Radio, Stack, Typography } from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import type { Question } from "@shared/xenforms/form";
import type { FieldProps } from "./types";

type ScaleQuestion = Extract<Question, { type: "linear_scale" | "rating" }>;

/** A linear scale (numbered radios between two labels; wraps on a phone) or a star rating (each star a radio). */
export default function ScaleAnswer({
  question,
  value,
  onChange,
  labelId,
  errorId,
  disabled,
}: FieldProps<ScaleQuestion>) {
  const picked = typeof value === "number" ? value : null;
  const name = `scale-${question.id}`;

  if (question.type === "rating") {
    const stars = Array.from({ length: question.stars }, (_, i) => i + 1);
    return (
      <Box
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={errorId}
        sx={{ display: "flex", flexWrap: "wrap" }}
      >
        {stars.map((n) => {
          const on = picked !== null && n <= picked;
          return (
            <Radio
              key={n}
              name={name}
              value={n}
              checked={picked === n}
              disabled={disabled}
              onChange={() => onChange(n)}
              // Tapping the chosen star again clears the rating.
              onClick={() => picked === n && onChange(undefined)}
              icon={<StarBorderIcon fontSize="large" />}
              checkedIcon={<StarIcon fontSize="large" />}
              inputProps={{ "aria-label": `${n} ${n === 1 ? "star" : "stars"}` }}
              sx={{
                width: 48,
                height: 48,
                color: on ? "warning.main" : "text.secondary",
                "&.Mui-checked": { color: "warning.main" },
              }}
            />
          );
        })}
      </Box>
    );
  }

  const values = Array.from({ length: question.max - question.min + 1 }, (_, i) => question.min + i);
  return (
    <Box role="radiogroup" aria-labelledby={labelId} aria-describedby={errorId}>
      <Stack direction="row" alignItems="flex-end" sx={{ flexWrap: "wrap", rowGap: 1 }}>
        {question.minLabel && (
          <Typography variant="body2" color="text.secondary" sx={{ pb: 1.5, pr: 1 }}>
            {question.minLabel}
          </Typography>
        )}
        {values.map((n) => (
          <Stack key={n} alignItems="center" sx={{ minWidth: 44 }}>
            <Typography variant="body2" color="text.secondary" component="span" aria-hidden>
              {n}
            </Typography>
            <Radio
              name={name}
              value={n}
              checked={picked === n}
              disabled={disabled}
              onChange={() => onChange(n)}
              inputProps={{ "aria-label": String(n) }}
            />
          </Stack>
        ))}
        {question.maxLabel && (
          <Typography variant="body2" color="text.secondary" sx={{ pb: 1.5, pl: 1 }}>
            {question.maxLabel}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
