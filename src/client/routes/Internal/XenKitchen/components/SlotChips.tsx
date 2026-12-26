import { Box, Chip } from "@mui/material";
import { PLAN_SLOTS, PLAN_SLOT_LABELS, type PlanSlot } from "@shared/xenkitchen/shopping";

/** Pick when in the day a meal is. */
export default function SlotChips({ value, onChange }: { value: PlanSlot; onChange: (slot: PlanSlot) => void }) {
  return (
    <Box role="group" aria-label="When in the day" sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
      {PLAN_SLOTS.map((s) => (
        <Chip
          key={s || "any"}
          label={PLAN_SLOT_LABELS[s]}
          variant={value === s ? "filled" : "outlined"}
          color={value === s ? "primary" : "default"}
          aria-pressed={value === s}
          onClick={() => onChange(s)}
          sx={{ height: 36, px: 0.5 }}
        />
      ))}
    </Box>
  );
}
