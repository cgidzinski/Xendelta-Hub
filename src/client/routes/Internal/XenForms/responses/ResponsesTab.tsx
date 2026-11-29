import { useState } from "react";
import {
  Box,
  Button,
  Card,
  FormControlLabel,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import InboxOutlinedIcon from "@mui/icons-material/InboxOutlined";
import LinkIcon from "@mui/icons-material/Link";
import { formatDistanceToNow } from "date-fns";
import { useSnackbar } from "notistack";
import EmptyState from "../../../../components/ui/EmptyState";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { downloadResponsesCsv, useDeleteFormResponse, useUpdateXenForm } from "../../../../hooks/xenforms/useXenForms";
import { useFormEditor } from "../FormEditor";
import SummaryView from "./SummaryView";
import IndividualView from "./IndividualView";

type View = "summary" | "individual";

/** The answers: a summary of every question, or one response at a time. */
export default function ResponsesTab() {
  const { form, canEdit, openShare } = useFormEditor();
  const { enqueueSnackbar } = useSnackbar();
  const confirm = useConfirm();
  const update = useUpdateXenForm(form._id);
  const removeAll = useDeleteFormResponse(form._id);
  const [view, setView] = useState<View>("summary");
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const count = form.response_count;
  const fail = (e: any) => enqueueSnackbar(e?.message ?? "Something went wrong", { variant: "error" });

  const download = async () => {
    setDownloading(true);
    try {
      await downloadResponsesCsv(form._id, form.name);
    } catch (e) {
      fail(e);
    } finally {
      setDownloading(false);
    }
  };

  const deleteAll = async () => {
    setMenu(null);
    const ok = await confirm({
      title: "Delete every response?",
      message: `All ${count} ${count === 1 ? "response is" : "responses are"} removed for good. The form stays.`,
      confirmLabel: "Delete all",
    });
    if (ok)
      removeAll.mutate("all", {
        onSuccess: () => enqueueSnackbar("Responses deleted", { variant: "success" }),
        onError: fail,
      });
  };

  return (
    <Stack spacing={2}>
      <Card
        variant="outlined"
        sx={{
          ...cardSx,
          px: { xs: 2, sm: 2.5 },
          py: 2,
          display: "flex",
          alignItems: "center",
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        <Box sx={{ flex: "1 1 200px" }}>
          <Typography variant="h5" component="p">
            {count} {count === 1 ? "response" : "responses"}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {form.last_response_at
              ? `Last one ${formatDistanceToNow(new Date(form.last_response_at), { addSuffix: true })}`
              : "None yet"}
          </Typography>
        </Box>
        {canEdit && (
          <FormControlLabel
            control={
              <Switch
                checked={form.settings.accepting}
                disabled={update.isPending}
                onChange={(e) => update.mutate({ settings: { accepting: e.target.checked } }, { onError: fail })}
              />
            }
            label="Accepting responses"
            sx={{ minHeight: 44 }}
          />
        )}
        <Button variant="outlined" startIcon={<DownloadIcon />} onClick={download} disabled={!count || downloading}>
          Download CSV
        </Button>
        {canEdit && (
          <>
            <IconButton aria-label="More" onClick={(e) => setMenu(e.currentTarget)} sx={{ width: 44, height: 44 }}>
              <MoreVertIcon />
            </IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              <MenuItem onClick={deleteAll} disabled={!count}>
                <ListItemIcon>
                  <DeleteSweepOutlinedIcon fontSize="small" />
                </ListItemIcon>
                Delete all responses
              </MenuItem>
            </Menu>
          </>
        )}
      </Card>

      {count === 0 ? (
        <EmptyState
          icon={<InboxOutlinedIcon />}
          title="No responses yet"
          description="Share the form to start collecting answers."
          action={
            <Button variant="contained" startIcon={<LinkIcon />} onClick={openShare}>
              Share
            </Button>
          }
        />
      ) : (
        <>
          <ToggleButtonGroup
            exclusive
            value={view}
            onChange={(_, v: View | null) => v && setView(v)}
            aria-label="How to see the responses"
            sx={{ alignSelf: "center" }}
          >
            <ToggleButton value="summary" sx={{ px: 2.5 }}>
              Summary
            </ToggleButton>
            <ToggleButton value="individual" sx={{ px: 2.5 }}>
              Individual
            </ToggleButton>
          </ToggleButtonGroup>
          {view === "summary" ? (
            <SummaryView form={form} canEdit={canEdit} />
          ) : (
            <IndividualView form={form} canEdit={canEdit} />
          )}
        </>
      )}
    </Stack>
  );
}
