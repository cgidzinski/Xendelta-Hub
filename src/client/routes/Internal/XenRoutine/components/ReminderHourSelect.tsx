import { MenuItem, TextField } from "@mui/material";
import { useRoutineSettings } from "../../../../hooks/xenroutine/useRoutines";

export const hourLabel = (h: number) => {
  const suffix = h < 12 ? "AM" : "PM";
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}:00 ${suffix}`;
};

// The select can't hold null, so "use my default" is this value.
const DEFAULT = "default";

interface Props {
  /** The hour for this routine, or null to use the person's default from Reminder settings. */
  value: number | null;
  onChange: (hour: number | null) => void;
  disabled?: boolean;
  helperText?: string;
}

/** "Remind me at" for one routine: the person's default time, or an hour of their own for this routine. */
export default function ReminderHourSelect({ value, onChange, disabled, helperText }: Props) {
  const { settings } = useRoutineSettings();
  return (
    <TextField
      select
      label="Remind me at"
      value={value ?? DEFAULT}
      fullWidth
      disabled={disabled}
      helperText={helperText}
      onChange={(e) => onChange(e.target.value === DEFAULT ? null : Number(e.target.value))}
    >
      <MenuItem value={DEFAULT}>My usual time{settings ? ` (${hourLabel(settings.remind_hour)})` : ""}</MenuItem>
      {Array.from({ length: 24 }, (_, h) => (
        <MenuItem key={h} value={h}>
          {hourLabel(h)}
        </MenuItem>
      ))}
    </TextField>
  );
}
