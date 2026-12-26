import { Button, IconButton, Tooltip } from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import { formatMinutes } from "@shared/xenkitchen/kitchen";
import { type TimerSource } from "@shared/xenkitchen/timers";
import { RADIUS } from "../../../../theme";
import { useTimers } from "./TimerProvider";
import { timerCountdown, timerFinished } from "./timerDisplay";

/** Start a timer of your own, for anything. */
export function NewTimerButton() {
  const { open } = useTimers();
  return (
    <Tooltip title="Timers">
      <IconButton aria-label="Timers" onClick={() => open()} sx={{ width: 44, height: 44, flexShrink: 0 }}>
        <TimerOutlinedIcon />
      </IconButton>
    </Tooltip>
  );
}

/** The timer written into a step: one press starts it, then it counts down in place. */
export function RecipeTimerButton({
  minutes,
  source,
  large = false,
}: {
  minutes: number;
  source: TimerSource;
  large?: boolean;
}) {
  const { timers, now, open, start, busy } = useTimers();
  const timer = timers.find((candidate) => candidate.sourceKey === source.key);
  const time = formatMinutes(minutes);
  const label = !timer
    ? time
    : timerFinished(timer, now)
      ? "Done"
      : `${timerCountdown(timer, now)}${timer.pausedMs !== null ? " · Paused" : ""}`;
  return (
    <Button
      variant="outlined"
      size={large ? "large" : "medium"}
      startIcon={timer ? <TimerOutlinedIcon /> : <PlayArrowIcon />}
      aria-label={timer ? `Timer: ${label}` : `Start a ${time} timer`}
      disabled={busy.has(source.key)}
      onClick={() =>
        timer
          ? open(timer.id)
          : void start({ durationSeconds: Math.max(1, Math.round(minutes * 60)), halfway: false, source })
      }
      sx={{
        mt: large ? 3 : 1,
        minHeight: large ? 56 : 44,
        px: large ? 3 : 2,
        borderRadius: RADIUS.pill,
        fontVariantNumeric: "tabular-nums",
        ...(large && { fontSize: "1.125rem" }),
        ...(timer && { bgcolor: "action.selected" }),
        "@media print": { display: "none" },
      }}
    >
      {label}
    </Button>
  );
}
