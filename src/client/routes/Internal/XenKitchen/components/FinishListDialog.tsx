import { Button, ButtonBase, Stack, Typography } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import type { ReactNode } from "react";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { RADIUS } from "../../../../theme";

function Choice({
  icon,
  title,
  detail,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <ButtonBase
      disabled={disabled}
      onClick={onClick}
      sx={{
        width: "100%",
        p: 1.5,
        gap: 1.5,
        alignItems: "flex-start",
        justifyContent: "flex-start",
        textAlign: "left",
        border: 1,
        borderColor: "divider",
        borderRadius: RADIUS.lg,
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      {icon}
      <span>
        <Typography component="span" sx={{ display: "block", fontWeight: 600 }}>
          {title}
        </Typography>
        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block" }}>
          {detail}
        </Typography>
      </span>
    </ButtonBase>
  );
}

interface FinishListDialogProps {
  open: boolean;
  /** How many recipes the list is for, and how many things on it nobody ticked. */
  recipes: number;
  unticked: number;
  busy: boolean;
  onBought: () => void;
  onDiscard: () => void;
  onClose: () => void;
}

/** The two ways a shopping list ends: everything on it is bought, or the whole list goes. */
export default function FinishListDialog({
  open,
  recipes,
  unticked,
  busy,
  onBought,
  onDiscard,
  onClose,
}: FinishListDialogProps) {
  const counts = recipes === 1 ? "The recipe counts as bought." : `All ${recipes} recipes count as bought.`;
  const rest =
    unticked === 0
      ? ""
      : unticked === 1
        ? " The item you didn’t tick is assumed bought or already owned."
        : ` The ${unticked} items you didn’t tick are assumed bought or already owned.`;
  return (
    <ResponsiveDialog
      sheet
      open={open}
      onClose={onClose}
      maxWidth="xs"
      title="Finish this list?"
      actions={<Button onClick={onClose}>Cancel</Button>}
    >
      <Stack spacing={1}>
        <Choice
          icon={<CheckIcon color="primary" />}
          title="Mark as bought"
          detail={recipes === 0 ? "Everything on the list counts as bought." : counts + rest}
          disabled={busy}
          onClick={onBought}
        />
        <Choice
          icon={<DeleteOutlineIcon color="primary" />}
          title="Discard list"
          detail="Deletes the whole list. Nothing is marked as bought."
          disabled={busy}
          onClick={onDiscard}
        />
      </Stack>
    </ResponsiveDialog>
  );
}
