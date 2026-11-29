import { useEffect, useState } from "react";
import { Button, FormControlLabel, Radio, RadioGroup, Stack, Typography } from "@mui/material";
import { CHAT_BULK_DELETE_MAX } from "@shared/chat";
import ResponsiveDialog from "../ui/ResponsiveDialog";

const COUNTS = [10, 25, 50, CHAT_BULK_DELETE_MAX];

interface Props {
  /** Whose messages; undefined keeps the dialog closed. */
  name?: string;
  /** "channel" or "chat", for the wording. */
  place: string;
  busy: boolean;
  onClose: () => void;
  onDelete: (count: number) => void;
}

/** Delete the last few messages one person posted here, for everyone. */
export default function DeleteRecentDialog({ name, place, busy, onClose, onDelete }: Props) {
  const [count, setCount] = useState(COUNTS[0]!);
  useEffect(() => {
    if (name) setCount(COUNTS[0]!);
  }, [name]);

  return (
    <ResponsiveDialog
      open={!!name}
      onClose={onClose}
      maxWidth="xs"
      title={`Delete messages from ${name ?? ""}`}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => onDelete(count)}>
            Delete
          </Button>
        </>
      }
    >
      <Stack spacing={1.5}>
        <Typography variant="body2" color="text.secondary">
          Their most recent messages in this {place} are removed for everyone. This can't be undone.
        </Typography>
        <RadioGroup aria-label="How many" value={String(count)} onChange={(e) => setCount(Number(e.target.value))}>
          {COUNTS.map((n) => (
            <FormControlLabel key={n} value={String(n)} control={<Radio />} label={`The last ${n}`} />
          ))}
        </RadioGroup>
      </Stack>
    </ResponsiveDialog>
  );
}
