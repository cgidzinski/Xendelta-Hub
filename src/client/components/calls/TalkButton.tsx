import { Button, Tooltip, Typography } from "@mui/material";
import RecordVoiceOverIcon from "@mui/icons-material/RecordVoiceOver";
import { useCall } from "../../contexts/CallContext";
import { RADIUS } from "../../theme";

/**
 * Push to talk as a button: hold it (a finger, the mouse, or Space/Enter while it has focus) and the others hear you.
 * Shown in the call controls in push-to-talk mode, which is how a phone without a keyboard talks, and (`compact`, just
 * the icon) in the call pill, so you can still talk while the call is minimised.
 */
export default function TalkButton({ disabled, compact = false }: { disabled: boolean; compact?: boolean }) {
  const { talking, setTalking, muted } = useCall();
  const off = disabled || muted;
  const isHoldKey = (key: string) => key === " " || key === "Enter";
  return (
    <Tooltip title={muted ? "Unmute to talk" : "Hold to talk"}>
      <span>
        <Button
          aria-label="Hold to talk"
          aria-pressed={talking}
          disabled={off}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            // Keep the press while the finger slides off the button.
            e.currentTarget.setPointerCapture(e.pointerId);
            setTalking(true);
          }}
          onPointerUp={() => setTalking(false)}
          onPointerCancel={() => setTalking(false)}
          onLostPointerCapture={() => setTalking(false)}
          onKeyDown={(e) => {
            if (!isHoldKey(e.key)) return;
            e.preventDefault();
            setTalking(true);
          }}
          onKeyUp={(e) => {
            if (!isHoldKey(e.key)) return;
            e.preventDefault();
            setTalking(false);
          }}
          onBlur={() => setTalking(false)}
          // A long press on a phone would otherwise select text or open a menu.
          onContextMenu={(e) => e.preventDefault()}
          sx={{
            ...(compact
              ? { minWidth: 40, minHeight: 40, p: 0, borderRadius: RADIUS.pill }
              : { minWidth: { xs: 50, sm: 66 }, minHeight: 52, px: 0.75, py: 0.5, borderRadius: RADIUS.md }),
            display: "flex",
            flexDirection: "column",
            gap: 0.25,
            touchAction: "none",
            userSelect: "none",
            WebkitTouchCallout: "none",
            color: talking ? "success.contrastText" : "text.primary",
            bgcolor: talking ? "success.main" : "action.hover",
            "&:hover": { bgcolor: talking ? "success.dark" : "action.selected" },
          }}
        >
          <RecordVoiceOverIcon fontSize={compact ? "small" : "medium"} />
          {!compact && <Typography variant="caption">Talk</Typography>}
        </Button>
      </span>
    </Tooltip>
  );
}
