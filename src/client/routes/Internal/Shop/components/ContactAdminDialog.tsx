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
      title="Contact an admin to buy gems"
      actions={
        <Button variant="contained" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary">
        You can&apos;t pay for gems online yet. Contact an admin and tell them you&apos;d like {gems.toLocaleString()}{" "}
        gems for {price}. Once you&apos;ve paid them, they&apos;ll add the gems to your account.
      </Typography>
    </ResponsiveDialog>
  );
}
