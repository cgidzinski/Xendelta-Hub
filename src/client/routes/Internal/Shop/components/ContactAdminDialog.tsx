import { Button, Typography } from "@mui/material";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";

interface ContactAdminDialogProps {
  open: boolean;
  /** The pack they picked. */
  gems: number;
  price: string;
  onClose: () => void;
}

/** Shown when someone tries to buy gems: there is no online payment, so an admin sells them and adds them by hand. */
export default function ContactAdminDialog({ open, gems, price, onClose }: ContactAdminDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      sheet
      title="E-transfer the admin to buy gems"
      actions={
        <Button variant="contained" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary">
        E-transfer {price} to the admin for {gems.toLocaleString()} gems, and put your username in the message.
        They&apos;ll add the gems to your account once it arrives.
      </Typography>
    </ResponsiveDialog>
  );
}
