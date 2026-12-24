import { useId, type ReactNode } from "react";
import { Box, Button, FormControlLabel, MenuItem, Slider, Stack, Switch, TextField, Typography } from "@mui/material";
import { sectionLabelSx } from "../../../../components/ui/surfaceStyles";
import { RADIUS } from "../../../../theme";

// The controls the Customize panel is built from. All of them apply as they change.

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" spacing={2} aria-label={title}>
      <Typography component="h3" variant="caption" sx={sectionLabelSx}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  labels,
  helperText,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  labels?: Partial<Record<T, string>>;
  helperText?: string;
  onChange: (value: T) => void;
}) {
  return (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      helperText={helperText}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <MenuItem key={option} value={option}>
          {labels?.[option] ?? option}
        </MenuItem>
      ))}
    </TextField>
  );
}

export function SwitchField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <FormControlLabel
      label={label}
      labelPlacement="start"
      control={<Switch checked={checked} onChange={(_, next) => onChange(next)} />}
      sx={{ ml: 0, justifyContent: "space-between" }}
    />
  );
}

export function SliderField({
  label,
  value,
  unit,
  min = 0,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  unit: "%" | "px";
  min?: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const text = unit === "%" ? `${value}%` : `${value} px`;
  return (
    <Box sx={{ px: 1 }}>
      <Stack direction="row" justifyContent="space-between" sx={{ mx: -1 }}>
        <Typography id={id} variant="body2">
          {label}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {text}
        </Typography>
      </Stack>
      <Slider
        aria-labelledby={id}
        aria-valuetext={text}
        size="small"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(_, next) => onChange(next as number)}
      />
    </Box>
  );
}

/** A colour, or null for the theme's own, which `fallback` shows. */
export function ColorField({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value: string | null;
  fallback: string;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ minHeight: 36 }}>
      <Typography component="label" htmlFor={id} variant="body2" sx={{ flex: 1 }}>
        {label}
      </Typography>
      {value ? (
        <Button size="small" onClick={() => onChange(null)} aria-label={`Use the theme's color for ${label}`}>
          Use theme
        </Button>
      ) : (
        <Typography variant="body2" color="text.secondary">
          Theme
        </Typography>
      )}
      <Box
        component="input"
        id={id}
        type="color"
        value={value ?? fallback}
        onChange={(event) => onChange(event.target.value)}
        sx={{
          width: 44,
          height: 32,
          p: 0.25,
          cursor: "pointer",
          bgcolor: "transparent",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: RADIUS.sm,
        }}
      />
    </Stack>
  );
}
