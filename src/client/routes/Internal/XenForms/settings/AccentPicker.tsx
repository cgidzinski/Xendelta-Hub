import { Box, ButtonBase, Tooltip } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { FORM_ACCENTS } from "@shared/xenforms/form";

/** Names for FORM_ACCENTS, in the same order (the chart palette: blue, orange, aqua, yellow, magenta, green, violet, red). */
const NAMES = ["Blue", "Orange", "Green", "Yellow", "Pink", "Leaf", "Violet", "Red"];

/** The form's colour: one of the hub's chart colours, each checked for contrast in both themes. */
export default function AccentPicker({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (accent: (typeof FORM_ACCENTS)[number]) => void;
}) {
  return (
    <Box role="radiogroup" aria-label="Form colour" sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
      {FORM_ACCENTS.map((accent, i) => {
        const selected = accent === value;
        return (
          <Tooltip key={accent} title={NAMES[i]}>
            <span>
              <ButtonBase
                role="radio"
                aria-checked={selected}
                aria-label={NAMES[i]}
                disabled={disabled}
                onClick={() => onChange(accent)}
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: "50%",
                  bgcolor: accent,
                  color: "common.white",
                  outline: selected ? 3 : 0,
                  outlineColor: "text.primary",
                  outlineStyle: "solid",
                  outlineOffset: 2,
                }}
              >
                {selected && <CheckIcon fontSize="small" />}
              </ButtonBase>
            </span>
          </Tooltip>
        );
      })}
    </Box>
  );
}
