import { useEffect, useState } from "react";
import { Button, Stack, TextField, Typography } from "@mui/material";
import { COMMUNITY_BAN_REASON_MAX } from "@shared/communities";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";

interface Props {
  /** Who is being banned; undefined keeps the dialog closed. */
  name?: string;
  communityName: string;
  busy: boolean;
  onClose: () => void;
  onBan: (reason: string) => void;
}

/** Ban someone, with an optional reason that the people who can ban see in the ban list. */
export default function BanDialog({ name, communityName, busy, onClose, onBan }: Props) {
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (name) setReason("");
  }, [name]);

  return (
    <ResponsiveDialog
      open={!!name}
      onClose={onClose}
      maxWidth="xs"
      title={`Ban ${name ?? ""}?`}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => onBan(reason.trim())}>
            Ban
          </Button>
        </>
      }
    >
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          {name} is taken out of {communityName} and can't be invited back until you lift the ban.
        </Typography>
        <TextField
          label="Reason (optional)"
          size="small"
          fullWidth
          multiline
          minRows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          helperText="Only people who can ban see this."
          slotProps={{ htmlInput: { maxLength: COMMUNITY_BAN_REASON_MAX } }}
        />
      </Stack>
    </ResponsiveDialog>
  );
}
