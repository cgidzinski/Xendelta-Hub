import { useId, useState } from "react";
import { Alert, Box, Button, FormControlLabel, IconButton, Stack, Switch, TextField, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import { formatTimerDuration, MAX_TIMER_SECONDS, parseTimerDuration } from "@shared/xenkitchen/timers";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../../components/ui/SectionLabel";
import { useTimers } from "./TimerProvider";
import { timerCountdown, timerFinished } from "./timerDisplay";

const QUICK_START_MINUTES = [5, 10, 15];
const NAME_MAX = 60;

/** Every timer, and a quick way to start another: name it if you like, then press how long. */
export function TimerDialog() {
  const titleId = useId();
  const { timers, now, panel, busy, error, loading, unavailable, close, retryList, edit, act, start } = useTimers();
  const [name, setName] = useState("");
  if (panel?.view === "new") return <NewTimer startName={panel.name} />;
  const starting = busy.has("new");
  return (
    <ResponsiveDialog
      sheet
      open
      maxWidth="xs"
      aria-labelledby={titleId}
      title={<span id={titleId}>Timers</span>}
      onClose={close}
    >
      <Stack spacing={1.5}>
        <TimerNotice />
        {error && (
          <Alert severity="error" action={error.retry && <Button onClick={error.retry}>Retry</Button>}>
            {error.message}
          </Alert>
        )}
        {unavailable && (
          <Alert severity="warning" action={<Button onClick={retryList}>Retry</Button>}>
            Couldn’t sync timers.
          </Alert>
        )}
        {loading && <ListSkeleton rows={2} />}
        {timers.map((timer) => {
          const finished = timerFinished(timer, now);
          const paused = timer.pausedMs !== null;
          const toggle = paused ? "Resume" : "Pause";
          const dismiss = finished ? "Dismiss" : "Cancel";
          return (
            <Box
              key={timer.id}
              sx={{
                pb: 1.5,
                borderBottom: 1,
                borderColor: panel?.view === "list" && panel.highlight === timer.id ? "primary.main" : "divider",
              }}
            >
              <Typography fontWeight={600} sx={{ overflowWrap: "anywhere" }}>
                {timer.label}
              </Typography>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="h4" component="div" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>
                    {timerCountdown(timer, now)}
                  </Typography>
                  {finished && (
                    <Typography variant="body2" color="success.main">
                      Done
                    </Typography>
                  )}
                  {paused && (
                    <Typography variant="body2" color="text.secondary">
                      Paused
                    </Typography>
                  )}
                </Box>
                {!finished && (
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={busy.has(timer.id)}
                    aria-label={`${toggle} ${timer.label}`}
                    startIcon={paused ? <PlayArrowIcon /> : <PauseIcon />}
                    onClick={() => void act(timer, paused ? "resume" : "pause")}
                  >
                    {toggle}
                  </Button>
                )}
                <IconButton
                  aria-label={`${dismiss} ${timer.label}`}
                  disabled={busy.has(timer.id)}
                  onClick={() => void act(timer, "dismiss")}
                >
                  <CloseIcon />
                </IconButton>
              </Stack>
            </Box>
          );
        })}
        <Box>
          <SectionLabel>{timers.length ? "Start another" : "Start a timer"}</SectionLabel>
          <TextField
            fullWidth
            size="small"
            label="Name (optional)"
            placeholder="Rice, laundry…"
            value={name}
            onChange={(event) => setName(event.target.value)}
            slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
            sx={{ my: 1 }}
          />
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1 }}>
            {QUICK_START_MINUTES.map((minutes) => (
              <Button
                key={minutes}
                variant="outlined"
                disabled={starting}
                sx={{ minWidth: 0, px: 0.5, minHeight: 44, whiteSpace: "nowrap" }}
                onClick={() => {
                  setName("");
                  void start({ durationSeconds: minutes * 60, halfway: false, name });
                }}
              >
                {minutes} min
              </Button>
            ))}
            <Button
              variant="outlined"
              disabled={starting}
              sx={{ minWidth: 0, px: 0.5, minHeight: 44 }}
              onClick={() => edit(name)}
            >
              Other…
            </Button>
          </Box>
        </Box>
      </Stack>
    </ResponsiveDialog>
  );
}

const QUICK_ADD_MINUTES = [1, 5, 10, 15];
const DURATION_ERROR = "Enter a time from 0:01 to 1440:00, in minutes or minutes and seconds.";

function NewTimer({ startName }: { startName: string }) {
  const { busy, error, clearError, close, start } = useTimers();
  const id = useId();
  const titleId = useId();
  const [duration, setDuration] = useState("");
  const [name, setName] = useState(startName);
  const [halfway, setHalfway] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const pending = busy.has("new");

  function add(minutes: number) {
    const seconds = duration.trim() ? parseTimerDuration(duration) : 0;
    if (seconds === null || seconds + minutes * 60 > MAX_TIMER_SECONDS) {
      setInvalid(true);
      return;
    }
    clearError();
    setDuration(formatTimerDuration(seconds + minutes * 60));
    setInvalid(false);
  }

  return (
    <ResponsiveDialog
      sheet
      open
      maxWidth="xs"
      aria-labelledby={titleId}
      title={<span id={titleId}>New timer</span>}
      onClose={close}
      actions={
        <Button fullWidth type="submit" form={id} variant="contained" disabled={pending}>
          Start timer
        </Button>
      }
    >
      <Stack
        component="form"
        id={id}
        spacing={2}
        onSubmit={(event) => {
          event.preventDefault();
          const seconds = parseTimerDuration(duration);
          if (!seconds) {
            setInvalid(true);
            return;
          }
          setInvalid(false);
          void start({ durationSeconds: seconds, halfway, name }, true);
        }}
      >
        <TimerNotice />
        {error && (
          <Alert severity="error" action={error.retry && <Button onClick={error.retry}>Retry</Button>}>
            {error.message}
          </Alert>
        )}
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 0.5 }}>
          {QUICK_ADD_MINUTES.map((minutes) => (
            <Button
              key={minutes}
              type="button"
              variant="outlined"
              size="small"
              disabled={pending}
              sx={{ minWidth: 0, px: 0.25, minHeight: 44, whiteSpace: "nowrap" }}
              onClick={() => add(minutes)}
            >
              +{minutes} min
            </Button>
          ))}
        </Box>
        <TextField
          fullWidth
          label="Duration"
          placeholder="0:00"
          value={duration}
          disabled={pending}
          error={invalid}
          helperText={invalid ? DURATION_ERROR : "Minutes and seconds"}
          onChange={(event) => {
            clearError();
            setDuration(event.target.value);
            setInvalid(false);
          }}
          slotProps={{
            htmlInput: {
              maxLength: 16,
              sx: { textAlign: "center", fontSize: "2rem", fontWeight: 600, fontVariantNumeric: "tabular-nums", py: 1 },
            },
          }}
        />
        <TextField
          fullWidth
          size="small"
          label="Name (optional)"
          value={name}
          disabled={pending}
          onChange={(event) => setName(event.target.value)}
          slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
        />
        <FormControlLabel
          label="Alert me halfway too"
          labelPlacement="start"
          sx={{ justifyContent: "space-between", ml: 0, mr: 0 }}
          control={
            <Switch
              checked={halfway}
              disabled={pending}
              onChange={(event) => {
                clearError();
                setHalfway(event.target.checked);
              }}
            />
          }
        />
      </Stack>
    </ResponsiveDialog>
  );
}

function TimerNotice() {
  const { notice, dismissNotice } = useTimers();
  return notice ? (
    <Alert severity="info" role="status" onClose={dismissNotice} sx={{ whiteSpace: "pre-line" }}>
      {notice}
    </Alert>
  ) : null;
}
