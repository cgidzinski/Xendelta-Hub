import { Box, Checkbox, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

interface ShoppingRowProps {
  name: string;
  amount?: string;
  got: boolean;
  onToggle: () => void;
  /** For things added by hand. */
  onRemove?: () => void;
}

/** One thing on a shopping list: tick it when you have it. */
export default function ShoppingRow({ name, amount, got, onToggle, onRemove }: ShoppingRowProps) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        minHeight: 52,
        pr: onRemove ? 0.5 : 1.5,
        "& + &": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <Box component="label" sx={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0, cursor: "pointer" }}>
        <Checkbox
          checked={got}
          onChange={onToggle}
          slotProps={{ input: { "aria-label": `Got ${name}` } }}
          sx={{ width: 48, height: 48 }}
        />
        <Typography
          sx={{
            flex: 1,
            minWidth: 0,
            overflowWrap: "anywhere",
            ...(got && { color: "text.disabled", textDecoration: "line-through" }),
          }}
        >
          {name}
        </Typography>
        {amount && (
          <Typography
            variant="body2"
            sx={{ pl: 1, whiteSpace: "nowrap", color: got ? "text.disabled" : "text.secondary" }}
          >
            {amount}
          </Typography>
        )}
      </Box>
      {onRemove && (
        <IconButton aria-label={`Remove ${name}`} onClick={onRemove} sx={{ width: 44, height: 44 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}
