import { useEffect, useState } from "react";
import { Button, FormControlLabel, Radio, RadioGroup, Stack, Typography } from "@mui/material";
import { TIMEOUT_OPTIONS } from "@shared/communities";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";

interface Props {
  /** Who is being timed out; undefined keeps the dialog closed. */
  name?: string;
  busy: boolean;
  onClose: () => void;
  onTimeout: (seconds: number) => void;
}

/** Time someone out for one of the set lengths: they can read but not post, react or talk in voice until it ends. */
export default function TimeoutDialog({ name, busy, onClose, onTimeout }: Props) {
  const [seconds, setSeconds] = useState<number>(TIMEOUT_OPTIONS[2].seconds);
  useEffect(() => {
    if (name) setSeconds(TIMEOUT_OPTIONS[2].seconds);
  }, [name]);

  return (
    <ResponsiveDialog
      open={!!name}
      onClose={onClose}
      maxWidth="xs"
      title={`Time out ${name ?? ""}`}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={() => onTimeout(seconds)}>
            Time out
          </Button>
        </>
      }
    >
      <Stack spacing={1.5}>
        <Typography variant="body2" color="text.secondary">
          {name} can still read, but can't send messages, react or talk in voice channels until it ends.
        </Typography>
        <RadioGroup aria-label="How long" value={String(seconds)} onChange={(e) => setSeconds(Number(e.target.value))}>
          {TIMEOUT_OPTIONS.map((o) => (
            <FormControlLabel key={o.seconds} value={String(o.seconds)} control={<Radio />} label={o.label} />
          ))}
        </RadioGroup>
      </Stack>
    </ResponsiveDialog>
  );
}
