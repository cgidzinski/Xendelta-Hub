import { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import { format, isValid } from "date-fns";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { addInterval } from "../../../../hooks/xenroutine/routineViews";
import ReminderHourSelect, { hourLabel } from "./ReminderHourSelect";
import {
  readingText,
  useRoutineSettings,
  type IntervalUnit,
  type Routine,
  type RoutineInput,
} from "../../../../hooks/xenroutine/useRoutines";

interface Props {
  open: boolean;
  routine?: Routine | null;
  /** When creating: start from this routine's name, category, notes, schedule and steps. */
  template?: Routine | null;
  onClose: () => void;
  onSubmit: (input: RoutineInput) => Promise<void> | void;
}

// Matches the server (MAX_ROUTINE_STEPS, and 100 characters a step).
const MAX_STEPS = 30;

const UNITS: IntervalUnit[] = ["days", "weeks", "months", "years"];
// <input type="date"> yields yyyy-MM-dd; anchoring at local noon keeps the calendar day
// stable in every timezone.
const toIso = (d: string) => new Date(`${d}T12:00:00`).toISOString();
// Start of the local day: a "not done yet" routine starting today is due immediately.
const toDayStartIso = (d: string) => new Date(`${d}T00:00:00`).toISOString();

// The pickers hold Dates; the form keeps yyyy-MM-dd strings ("" while empty or mid-typing).
const toDate = (d: string) => (d ? new Date(`${d}T12:00:00`) : null);
const fromDate = (d: Date | null) => (d && isValid(d) ? format(d, "yyyy-MM-dd") : "");

export default function RoutineDialog({ open, routine, template, onClose, onSubmit }: Props) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [every, setEvery] = useState("3");
  const [unit, setUnit] = useState<IntervalUnit>("months");
  const [startDate, setStartDate] = useState("");
  // Create only: was the job actually done on the start date?
  const [alreadyDone, setAlreadyDone] = useState(true);
  const [dueAt, setDueAt] = useState("");
  // Create only: the reminder hour for this routine (null = the person's usual time).
  const [remindHour, setRemindHour] = useState<number | null>(null);
  const { settings } = useRoutineSettings();
  // The checklist being edited; a step that has an _id is an existing one (it keeps its tick).
  const [steps, setSteps] = useState<Array<{ key: number; _id?: string; text: string }>>([]);
  const [saving, setSaving] = useState(false);
  // Reading-based routines (oil change every 5,000 km): the unit, the amount, and where it stands.
  const [byReading, setByReading] = useState(false);
  const [tUnit, setTUnit] = useState("km");
  const [tEvery, setTEvery] = useState("5000");
  const [tLast, setTLast] = useState("0");
  const [tCurrent, setTCurrent] = useState("0");

  useEffect(() => {
    if (!open) return;
    const from = routine ?? template;
    setName(routine ? routine.name : template ? `${template.name} (copy)` : "");
    setCategory(from?.category ?? "");
    setNotes(from?.notes ?? "");
    setEvery(String(from?.interval.every ?? 3));
    setUnit(from?.interval.unit ?? "months");
    setStartDate(format(new Date(), "yyyy-MM-dd"));
    setAlreadyDone(true);
    setRemindHour(null);
    setDueAt(routine ? format(new Date(routine.due_at), "yyyy-MM-dd") : "");
    setByReading(from?.kind === "threshold");
    setTUnit(from?.threshold?.unit ?? "km");
    setTEvery(String(from?.threshold?.every ?? 5000));
    setTLast(String(from?.threshold?.last_done_value ?? 0));
    setTCurrent(String(from?.threshold?.current_value ?? 0));
    setSteps((from?.checklist ?? []).map((c, i) => ({ key: i, _id: routine ? c._id : undefined, text: c.text })));
  }, [open, routine, template]);

  const everyNum = Number(every);
  const today = format(new Date(), "yyyy-MM-dd");
  // A start date in the future can't have been done yet, so it is simply the first due date.
  const future = !!startDate && startDate > today;
  const doneOnStart = alreadyDone && !future;
  const startOk = !!routine || !!startDate;
  const tEveryNum = Number(tEvery);
  const readingsOk =
    tEvery !== "" && tEveryNum > 0 && tLast !== "" && tCurrent !== "" && Number(tCurrent) >= Number(tLast);
  const valid = byReading
    ? name.trim().length > 0 && readingsOk
    : name.trim().length > 0 && Number.isInteger(everyNum) && everyNum >= 1 && startOk;

  const firstReminder = (() => {
    if (routine || !startDate || !Number.isInteger(everyNum) || everyNum < 1) return null;
    const hour = remindHour ?? settings?.remind_hour;
    const at = hour === undefined ? "" : ` at ${hourLabel(hour)}`;
    if (doneOnStart) {
      return `First reminder: ${format(addInterval(new Date(`${startDate}T12:00:00`), { every: everyNum, unit }), "PP")}${at}`;
    }
    return startDate <= today
      ? `Due now — you'll be reminded${at ? ` today${at}` : " right away"}.`
      : `First reminder: ${format(new Date(`${startDate}T12:00:00`), "PP")}${at}`;
  })();

  const submit = async () => {
    setSaving(true);
    try {
      const common = {
        ...(!routine && remindHour !== null ? { remind_hour: remindHour } : {}),
        name: name.trim(),
        notes,
        checklist: steps
          .filter((st) => st.text.trim())
          .map((st) => ({ ...(st._id ? { _id: st._id } : {}), text: st.text.trim() })),
      };
      if (byReading) {
        await onSubmit({
          ...common,
          kind: "threshold",
          threshold: {
            unit: tUnit.trim(),
            every: tEveryNum,
            last_done_value: Number(tLast),
            current_value: Number(tCurrent),
          },
          ...(routine ? { category: category.trim() } : {}),
        });
        onClose();
        return;
      }
      await onSubmit({
        ...common,
        interval: { every: everyNum, unit },
        // Edit keeps whatever category it had; create has none for now.
        ...(routine ? { category: category.trim(), ...(dueAt ? { due_at: toIso(dueAt) } : {}) } : {}),
        // Create: if it was done on the start date the server sets the first due date
        // one interval later; if not, the start date itself is the first due date.
        ...(!routine && startDate
          ? doneOnStart
            ? { last_done_at: toIso(startDate) }
            : { due_at: toDayStartIso(startDate) }
          : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{routine ? "Edit routine" : "New routine"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            fullWidth
            placeholder="Replace fridge water filter"
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
          {routine && routine.category && (
            <TextField
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 50 } }}
            />
          )}
          {!routine && (
            <ToggleButtonGroup
              exclusive
              fullWidth
              size="small"
              color="primary"
              value={byReading ? "reading" : "time"}
              onChange={(_, v) => {
                if (v) setByReading(v === "reading");
              }}
            >
              <ToggleButton value="time">By time</ToggleButton>
              <ToggleButton value="reading">By reading (km, hours…)</ToggleButton>
            </ToggleButtonGroup>
          )}
          {byReading ? (
            <>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Every"
                  type="number"
                  value={tEvery}
                  onChange={(e) => setTEvery(e.target.value)}
                  slotProps={{ htmlInput: { min: 0, step: "any" } }}
                  sx={{ width: 140 }}
                />
                <TextField
                  label="Unit"
                  value={tUnit}
                  onChange={(e) => setTUnit(e.target.value)}
                  placeholder="km"
                  fullWidth
                  slotProps={{ htmlInput: { maxLength: 20 } }}
                />
              </Stack>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Last done at"
                  type="number"
                  value={tLast}
                  onChange={(e) => setTLast(e.target.value)}
                  helperText="Reading when it was last done"
                  slotProps={{ htmlInput: { step: "any" } }}
                  fullWidth
                />
                <TextField
                  label="Reading now"
                  type="number"
                  value={tCurrent}
                  onChange={(e) => setTCurrent(e.target.value)}
                  error={tCurrent !== "" && tLast !== "" && Number(tCurrent) < Number(tLast)}
                  slotProps={{ htmlInput: { step: "any" } }}
                  fullWidth
                />
              </Stack>
              {readingsOk && (
                <Typography variant="body2" color="text.secondary">
                  Due at {readingText(Number(tLast) + tEveryNum, tUnit.trim())}. Each time you finish it, the next one
                  counts from the reading you finished at.
                </Typography>
              )}
            </>
          ) : (
            <>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Every"
                  type="number"
                  value={every}
                  onChange={(e) => setEvery(e.target.value)}
                  slotProps={{ htmlInput: { min: 1, max: 1000 } }}
                  sx={{ width: 120 }}
                />
                <TextField
                  select
                  label="Unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as IntervalUnit)}
                  fullWidth
                >
                  {UNITS.map((u) => (
                    <MenuItem key={u} value={u}>
                      {u}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
              {routine ? (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <DatePicker
                    label="Next due"
                    value={toDate(dueAt)}
                    onChange={(d) => setDueAt(fromDate(d))}
                    slotProps={{ textField: { fullWidth: true }, actionBar: { actions: ["today", "accept"] } }}
                  />
                  <Button onClick={() => setDueAt(today)} disabled={dueAt === today}>
                    Today
                  </Button>
                </Stack>
              ) : (
                <>
                  <DatePicker
                    label="Start date"
                    value={toDate(startDate)}
                    onChange={(d) => setStartDate(fromDate(d))}
                    slotProps={{ textField: { fullWidth: true }, actionBar: { actions: ["today", "accept"] } }}
                  />
                  {!future && (
                    <ToggleButtonGroup
                      exclusive
                      fullWidth
                      size="small"
                      color="primary"
                      value={alreadyDone ? "done" : "not"}
                      onChange={(_, v) => {
                        if (v) setAlreadyDone(v === "done");
                      }}
                    >
                      <ToggleButton value="done">I did it on this date</ToggleButton>
                      <ToggleButton value="not">Not done yet</ToggleButton>
                    </ToggleButtonGroup>
                  )}
                  <ReminderHourSelect value={remindHour} onChange={setRemindHour} />
                  {firstReminder && (
                    <Typography variant="body2" color="text.secondary">
                      {firstReminder}
                    </Typography>
                  )}
                </>
              )}
            </>
          )}
          {!routine && byReading && <ReminderHourSelect value={remindHour} onChange={setRemindHour} />}
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">
              Steps (optional): things to tick off each time, like a monthly car check
            </Typography>
            {steps.map((st, i) => (
              <Stack key={st.key} direction="row" spacing={0.5} alignItems="center">
                <TextField
                  size="small"
                  fullWidth
                  value={st.text}
                  placeholder={`Step ${i + 1}`}
                  onChange={(e) =>
                    setSteps((all) => all.map((x) => (x.key === st.key ? { ...x, text: e.target.value } : x)))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && steps.length < MAX_STEPS) {
                      e.preventDefault();
                      setSteps((all) => {
                        const next = [...all];
                        next.splice(i + 1, 0, { key: Math.max(0, ...all.map((x) => x.key)) + 1, text: "" });
                        return next;
                      });
                    }
                  }}
                  slotProps={{ htmlInput: { maxLength: 100, "aria-label": `Step ${i + 1}` } }}
                />
                <IconButton
                  size="small"
                  aria-label={`Remove step ${i + 1}`}
                  onClick={() => setSteps((all) => all.filter((x) => x.key !== st.key))}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            ))}
            <Button
              size="small"
              startIcon={<AddIcon />}
              disabled={steps.length >= MAX_STEPS}
              onClick={() => setSteps((all) => [...all, { key: Math.max(0, ...all.map((x) => x.key)) + 1, text: "" }])}
              sx={{ alignSelf: "flex-start" }}
            >
              Add step
            </Button>
          </Stack>
          <TextField
            label="Notes (part numbers, spares…)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 1000 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={!valid || saving}>
          {routine ? "Save" : "Create"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
