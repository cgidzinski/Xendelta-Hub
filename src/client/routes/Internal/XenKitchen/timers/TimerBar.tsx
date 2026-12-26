import { Box, Button, ButtonBase, Card, IconButton, Typography } from "@mui/material";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import { RADIUS } from "../../../../theme";
import { useTimers } from "./TimerProvider";
import { barTimer, timerCountdown, timerFinished } from "./timerDisplay";

/**
 * The timers under way, in one bar: the one that needs attention first, how many more there are, and the way to all of
 * them. It shows only while there are timers.
 */
export function TimerBar() {
  const { timers, now, busy, open, act } = useTimers();
  const timer = barTimer(timers, now);
  if (!timer) return null;
  const finished = timerFinished(timer, now);
  const paused = timer.pausedMs !== null;
  const more = timers.length - 1;
  return (
    <Card
      component="section"
      variant="outlined"
      aria-label="Timers"
      sx={{ display: "flex", alignItems: "center", minHeight: 60, pr: 0.5, borderRadius: RADIUS.xl }}
    >
      <ButtonBase
        onClick={() => open(timer.id)}
        aria-label={`Show all timers. ${timer.label}, ${finished ? "done" : timerCountdown(timer, now)}`}
        sx={{ flex: 1, minWidth: 0, alignSelf: "stretch", gap: 1.25, pl: 1.75, pr: 0.5, textAlign: "left" }}
      >
        <TimerOutlinedIcon fontSize="small" color={finished ? "success" : "primary"} />
        <Typography
          component="span"
          sx={{
            fontSize: "1.25rem",
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            color: finished ? "success.main" : "text.primary",
          }}
        >
          {finished ? "Done" : timerCountdown(timer, now)}
        </Typography>
        <Typography component="span" variant="body2" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {timer.label}
        </Typography>
        {more > 0 && (
          <Typography component="span" variant="caption" color="primary" sx={{ fontWeight: 600 }}>
            +{more}
          </Typography>
        )}
        <ExpandLessIcon fontSize="small" color="action" />
      </ButtonBase>
      {finished ? (
        <Button
          disabled={busy.has(timer.id)}
          aria-label={`Dismiss ${timer.label}`}
          onClick={() => void act(timer, "dismiss")}
          sx={{ minHeight: 44 }}
        >
          Dismiss
        </Button>
      ) : (
        <IconButton
          disabled={busy.has(timer.id)}
          aria-label={`${paused ? "Resume" : "Pause"} ${timer.label}`}
          onClick={() => void act(timer, paused ? "resume" : "pause")}
          sx={{ width: 44, height: 44 }}
        >
          {paused ? <PlayArrowIcon /> : <PauseIcon />}
        </IconButton>
      )}
    </Card>
  );
}

/** The bar pinned to the bottom of the page. `raised` lifts it above the call pill on a phone. */
export function FloatingTimerBar({ raised = false }: { raised?: boolean }) {
  return (
    <Box
      sx={{
        position: "fixed",
        zIndex: "appBar",
        left: { xs: 12, sm: "auto" },
        right: { xs: 12, sm: 24 },
        width: { sm: 380 },
        bottom: { xs: raised ? 76 : "max(16px, env(safe-area-inset-bottom))", sm: 24 },
        borderRadius: RADIUS.xl,
        boxShadow: 6,
        "@media print": { display: "none" },
      }}
    >
      <TimerBar />
    </Box>
  );
}
