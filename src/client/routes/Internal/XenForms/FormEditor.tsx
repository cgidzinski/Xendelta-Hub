import { useState } from "react";
import { Link as RouterLink, Outlet, useLocation, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { Alert, Badge, Box, Button, Chip, Stack, Tab, Tabs, Typography } from "@mui/material";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import LinkIcon from "@mui/icons-material/Link";
import PageContainer from "../../../components/ui/PageContainer";
import DetailHeader from "../../../components/ui/DetailHeader";
import DetailSkeleton from "../../../components/ui/DetailSkeleton";
import { useTitle } from "../../../hooks/useTitle";
import { useXenForm, type XenFormDetail } from "../../../hooks/xenforms/useXenForms";
import ShareDialog from "./share/ShareDialog";

/** What the editor's tabs get from the layout: the form, and whether the caller may change it. */
export interface FormEditorContext {
  form: XenFormDetail;
  canEdit: boolean;
  openShare: () => void;
}

export const useFormEditor = () => useOutletContext<FormEditorContext>();

const TABS = ["", "responses", "settings"] as const;

/** A form: Questions, Responses and Settings tabs under one header with Preview and Share. */
export default function FormEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: form, isLoading, isError } = useXenForm(id);
  const [shareOpen, setShareOpen] = useState(false);
  useTitle(form ? `${form.name} - XenForms` : "XenForms");

  const tail = location.pathname.split("/").pop() ?? "";
  const tab = Math.max(0, TABS.indexOf(tail as (typeof TABS)[number]));

  if (isLoading) {
    return (
      <PageContainer width="narrow">
        <DetailSkeleton />
      </PageContainer>
    );
  }
  if (isError || !form) {
    return (
      <PageContainer width="narrow">
        <Alert severity="error">This form doesn't exist, or you're no longer in it.</Alert>
      </PageContainer>
    );
  }

  const canEdit = form.my_role === "owner" || form.my_role === "editor";
  const context: FormEditorContext = { form, canEdit, openShare: () => setShareOpen(true) };

  return (
    <PageContainer width="narrow">
      <DetailHeader
        title={form.name}
        subtitle={
          form.closed_reason ? (
            <Chip size="small" label="Not accepting responses" variant="outlined" />
          ) : form.share.enabled ? (
            <Typography variant="caption" color="text.secondary">
              Accepting responses
            </Typography>
          ) : (
            <Typography variant="caption" color="text.secondary">
              Not shared yet
            </Typography>
          )
        }
        backLabel="All forms"
        onBack={() => navigate("/internal/xenforms")}
        actions={
          <Stack direction="row" spacing={1}>
            <Button
              component={RouterLink}
              to={`/internal/xenforms/${form._id}/preview`}
              variant="outlined"
              startIcon={<VisibilityOutlinedIcon />}
            >
              Preview
            </Button>
            <Button variant="contained" startIcon={<LinkIcon />} onClick={() => setShareOpen(true)}>
              Share
            </Button>
          </Stack>
        }
        tabs={
          <Tabs value={tab} onChange={(_, v: number) => navigate(`/internal/xenforms/${form._id}/${TABS[v]}`)}>
            <Tab label="Questions" />
            <Tab
              label={
                <Badge
                  color="primary"
                  badgeContent={form.response_count}
                  max={999}
                  sx={{ "& .MuiBadge-badge": { right: -14 } }}
                >
                  Responses
                </Badge>
              }
            />
            <Tab label="Settings" />
          </Tabs>
        }
      />
      <Box sx={{ mt: 2 }}>
        <Outlet context={context} />
      </Box>
      <ShareDialog form={form} open={shareOpen} onClose={() => setShareOpen(false)} />
    </PageContainer>
  );
}
