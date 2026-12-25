import { useId, useState, type ReactNode } from "react";
import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  MenuItem,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { sectionLabelSx } from "../../../../components/ui/surfaceStyles";
import { RADIUS } from "../../../../theme";

// The controls the sidebar is built from. All of them apply as they change.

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

/**
 * A line of text that applies as it is typed. Saving trims it, so what is being typed is kept here until the field is left:
 * otherwise the space before the next word would vanish.
 */
export function LiveTextField({
  label,
  value,
  maxLength,
  required = false,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  /** Emptying it changes nothing: the last text comes back when the field is left. */
  required?: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <TextField
      fullWidth
      size="small"
      label={label}
      placeholder={placeholder}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = event.target.value.trim();
        if (next !== value && (next || !required)) onChange(next);
      }}
      onBlur={() => setDraft(undefined)}
      slotProps={{ htmlInput: { maxLength } }}
    />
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

/** A whole number to type. Only one that is allowed is applied; the last one comes back when the field is left. */
export function NumberField({
  label,
  value,
  min,
  max,
  helperText,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  helperText?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const allowed = (text: string) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max;
  const wrong = draft !== undefined && !allowed(draft);
  return (
    <TextField
      fullWidth
      size="small"
      type="number"
      label={label}
      value={draft ?? value}
      error={wrong}
      helperText={wrong ? `Enter a whole number from ${min} to ${max}.` : helperText}
      onChange={(event) => {
        setDraft(event.target.value);
        if (allowed(event.target.value)) onChange(Number(event.target.value));
      }}
      onBlur={() => setDraft(undefined)}
      slotProps={{ htmlInput: { min, max, step: 1 } }}
    />
  );
}

/** A small count, one at a time. */
export function StepperField({
  label,
  value,
  min = 1,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const step = (by: 1 | -1) => (
    <IconButton
      aria-label={by < 0 ? `Fewer ${label.toLowerCase()}` : `More ${label.toLowerCase()}`}
      disabled={by < 0 ? value <= min : value >= max}
      onClick={() => onChange(value + by)}
    >
      {by < 0 ? <RemoveIcon fontSize="small" /> : <AddIcon fontSize="small" />}
    </IconButton>
  );
  return (
    <Stack role="group" aria-label={label} direction="row" alignItems="center">
      <Typography sx={{ flex: 1 }}>{label}</Typography>
      {step(-1)}
      <Typography role="status" sx={{ minWidth: 28, textAlign: "center" }}>
        {value}
      </Typography>
      {step(1)}
    </Stack>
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
