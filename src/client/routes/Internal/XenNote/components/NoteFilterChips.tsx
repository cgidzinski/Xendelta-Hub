import { Box, Chip } from "@mui/material";
import { alpha } from "@mui/material/styles";

interface NoteFilterChipsProps {
  /** Whether only notes shared with me are shown. Omit where that can't be chosen (the archive). */
  sharedOnly?: boolean;
  label: string | null;
  labels: string[];
  onShared: (on: boolean) => void;
  onLabel: (label: string | null) => void;
  onAll: () => void;
}

/** What the board is narrowed to, as one row of chips that scrolls sideways. Tap a chosen chip again to clear it. */
export default function NoteFilterChips({ sharedOnly, label, labels, onShared, onLabel, onAll }: NoteFilterChipsProps) {
  // A label from a link or a note since changed can be chosen without being in use any more.
  const names = label && !labels.includes(label) ? [label, ...labels] : labels;
  const chip = (key: string, text: string, on: boolean, run: () => void) => (
    <Chip
      key={key}
      label={text}
      variant="outlined"
      aria-pressed={on}
      onClick={run}
      sx={[
        {
          position: "relative",
          flexShrink: 0,
          overflow: "visible",
          // A 44px tall target around a 32px chip.
          "&::before": { content: '""', position: "absolute", inset: "-6px 0" },
        },
        on && {
          color: "primary.main",
          borderColor: "transparent",
          fontWeight: 500,
          bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14),
        },
      ]}
    />
  );
  return (
    <Box
      role="group"
      aria-label="Filter notes"
      sx={{
        display: "flex",
        gap: 1,
        overflowX: "auto",
        scrollbarWidth: "none",
        // Run to the edges of the page on a phone, so a cut-off chip shows there is more.
        mx: { xs: -1.5, sm: 0 },
        px: { xs: 1.5, sm: 0 },
        py: 0.75,
        mb: 2,
      }}
    >
      {chip("all", "All", !sharedOnly && !label, onAll)}
      {sharedOnly !== undefined && chip("shared", "Shared with me", sharedOnly, () => onShared(!sharedOnly))}
      {names.map((name) => chip(`label:${name}`, name, name === label, () => onLabel(name === label ? null : name)))}
    </Box>
  );
}
