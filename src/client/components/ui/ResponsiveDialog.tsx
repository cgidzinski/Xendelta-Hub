import { Dialog, DialogActions, DialogContent, DialogTitle, IconButton, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import type { ReactNode } from "react";
import type { DialogProps, SxProps, Theme } from "@mui/material";

interface ResponsiveDialogProps extends Omit<DialogProps, "title" | "fullScreen"> {
  title: ReactNode;
  onClose: () => void;
  actions?: ReactNode;
  /** On a phone, a sheet at the bottom of the screen instead of a full-screen page. For a few quick choices. */
  sheet?: boolean;
}

const sheetSx = {
  "& .MuiDialog-container": { alignItems: "flex-end" },
  "& .MuiDialog-paper": {
    m: 0,
    width: "100%",
    maxWidth: "100%",
    maxHeight: "85dvh",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    pb: "env(safe-area-inset-bottom)",
  },
} satisfies SxProps<Theme>;

/** Dialog that goes full screen on phones (or, with `sheet`, slides to the bottom), with the standard title row and actions row. */
export default function ResponsiveDialog({
  title,
  onClose,
  actions,
  children,
  maxWidth = "sm",
  sheet = false,
  "aria-labelledby": labelledBy,
  ...rest
}: ResponsiveDialogProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  return (
    <Dialog
      fullWidth
      maxWidth={maxWidth}
      fullScreen={isMobile && !sheet}
      onClose={onClose}
      aria-labelledby={labelledBy}
      {...(sheet && isMobile ? { sx: sheetSx } : {})}
      {...rest}
    >
      <DialogTitle
        id={labelledBy ? `${labelledBy}-row` : undefined}
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}
      >
        {title}
        <IconButton onClick={onClose} aria-label="Close" size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>{children}</DialogContent>
      {actions && <DialogActions sx={{ px: 3, pb: 2 }}>{actions}</DialogActions>}
    </Dialog>
  );
}
