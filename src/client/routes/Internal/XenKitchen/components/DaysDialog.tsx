import { Button, Chip, IconButton, Stack, TextField, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { addDays, format, isSameDay } from "date-fns";
import { PLAN_VIEW_MAX_DAYS } from "@shared/xenkitchen/shopping";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { DAY, clampDays, dayFromParam, today } from "../planDays";

const QUICK = [3, 7, 14, 30];

interface Props {
  open: boolean;
  title: string;
  start: Date;
  count: number;
  onChange: (next: { from?: Date; days?: number }) => void;
  onClose: () => void;
}

/** Choose a run of days: the first day, and how many. Changes apply as they are made. */
export default function DaysDialog({ open, title, start, count, onChange, onClose }: Props) {
  const last = addDays(start, count - 1);
  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      title={title}
      actions={
        <>
          <Button onClick={() => onChange({ from: today() })} disabled={isSameDay(start, today())}>
            Start today
          </Button>
          <Button variant="contained" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <Stack spacing={2.5} sx={{ pt: 1 }}>
        <TextField
          type="date"
          label="From"
          fullWidth
          value={format(start, DAY)}
          onChange={(e) => {
            const d = dayFromParam(e.target.value);
            if (d) onChange({ from: d });
          }}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <Stack direction="row" alignItems="center" spacing={1}>
          <Typography sx={{ flex: 1 }}>Number of days</Typography>
          <IconButton
            aria-label="One day fewer"
            disabled={count <= 1}
            onClick={() => onChange({ days: count - 1 })}
            sx={{ width: 44, height: 44 }}
          >
            <RemoveIcon />
          </IconButton>
          <Typography sx={{ minWidth: 32, textAlign: "center", fontWeight: 600 }} aria-live="polite">
            {count}
          </Typography>
          <IconButton
            aria-label="One day more"
            disabled={count >= PLAN_VIEW_MAX_DAYS}
            onClick={() => onChange({ days: clampDays(count + 1) })}
            sx={{ width: 44, height: 44 }}
          >
            <AddIcon />
          </IconButton>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
          {QUICK.map((n) => (
            <Chip
              key={n}
              label={`${n} days`}
              variant={count === n ? "filled" : "outlined"}
              color={count === n ? "primary" : "default"}
              aria-pressed={count === n}
              onClick={() => onChange({ days: n })}
              sx={{ height: 44, borderRadius: 22, px: 0.5 }}
            />
          ))}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {count === 1 ? format(start, "EEEE, MMM d") : `Until ${format(last, "EEEE, MMM d")}`}
        </Typography>
      </Stack>
    </ResponsiveDialog>
  );
}
