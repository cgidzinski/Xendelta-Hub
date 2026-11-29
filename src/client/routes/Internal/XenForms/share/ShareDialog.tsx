import { useRef, useState } from "react";
import {
  Box,
  Button,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useSnackbar } from "notistack";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../../components/ui/SectionLabel";
import LinkQrCode from "../../../../components/ui/LinkQrCode";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { useFormShare, type XenFormDetail } from "../../../../hooks/xenforms/useXenForms";
import PeopleSection from "./PeopleSection";

export const formLink = (token: string) => `${window.location.origin}/f/${token}`;

/** The public link (on/off, copy, QR code, replace) and the people who can edit or see answers. */
export default function ShareDialog({
  form,
  open,
  onClose,
}: {
  form: XenFormDetail;
  open: boolean;
  onClose: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const confirm = useConfirm();
  const share = useFormShare(form._id);
  const [showQr, setShowQr] = useState(false);
  const linkField = useRef<HTMLInputElement>(null);
  const canEdit = form.my_role === "owner" || form.my_role === "editor";
  const owner = form.my_role === "owner";
  const url = form.share.enabled && form.share.token ? formLink(form.share.token) : "";

  const run = (action: "enable" | "disable" | "rotate") =>
    share.mutate(action, {
      onSuccess: () => {
        if (action === "rotate") enqueueSnackbar("New link made. The old one no longer works.", { variant: "success" });
      },
      onError: (e: any) => enqueueSnackbar(e?.message ?? "Couldn't change the link", { variant: "error" }),
    });

  const copy = async (field?: HTMLInputElement | null) => {
    try {
      await navigator.clipboard.writeText(url);
      enqueueSnackbar("Link copied", { variant: "success" });
    } catch {
      field?.select();
      enqueueSnackbar("Couldn't copy. The link is selected: copy it from there.", { variant: "warning" });
    }
  };

  const rotate = async () => {
    const ok = await confirm({
      title: "Make a new link?",
      message: "The current link stops working, for everyone who has it. You'll get a new one to share.",
      confirmLabel: "Make new link",
    });
    if (ok) run("rotate");
  };

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={`Share "${form.name}"`}
      aria-labelledby="xenforms-share"
      actions={<Button onClick={onClose}>Done</Button>}
    >
      <Stack spacing={1.5}>
        <SectionLabel sx={{ mb: 0 }}>Link to fill it in</SectionLabel>
        <FormControlLabel
          control={
            <Switch
              checked={form.share.enabled}
              disabled={!canEdit || share.isPending}
              onChange={(e) => run(e.target.checked ? "enable" : "disable")}
            />
          }
          label="Anyone with the link can respond"
          sx={{ minHeight: 44 }}
        />
        {!canEdit && (
          <Typography variant="body2" color="text.secondary">
            Only the form's owner and editors can turn the link on or off.
          </Typography>
        )}
        {url && (
          <>
            <TextField
              value={url}
              fullWidth
              size="small"
              label="Form link"
              inputRef={linkField}
              onFocus={(e) => e.target.select()}
              slotProps={{
                input: {
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Copy link">
                        <IconButton edge="end" onClick={() => copy(linkField.current)} aria-label="Copy link">
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              <Button variant="contained" startIcon={<ContentCopyIcon />} onClick={() => copy(linkField.current)}>
                Copy link
              </Button>
              <Button variant="outlined" startIcon={<QrCode2Icon />} onClick={() => setShowQr((v) => !v)}>
                {showQr ? "Hide QR code" : "Show QR code"}
              </Button>
              {owner && (
                <Button color="inherit" startIcon={<RefreshIcon />} onClick={rotate} disabled={share.isPending}>
                  Make a new link
                </Button>
              )}
            </Box>
            {showQr && <LinkQrCode url={url} name={form.name} />}
          </>
        )}
      </Stack>
      <Divider sx={{ my: 2.5 }} />
      <PeopleSection form={form} onGone={onClose} />
    </ResponsiveDialog>
  );
}
