import { useRef } from "react";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { useUploadProgress } from "../../../../hooks/useUploadProgress";
import UploadProgress from "../../../../components/ui/UploadProgress";
import { useSnackbar } from "notistack";
import { useFormHeader, type XenFormDetail } from "../../../../hooks/xenforms/useXenForms";
import { overlayButtonSx } from "../../../../components/ui/surfaceStyles";
import type { FormDraft } from "./formDraft";

interface Props {
  form: XenFormDetail;
  draft: FormDraft;
  editable: boolean;
  onChange: (patch: Partial<Pick<FormDraft, "name" | "description">>) => void;
}

/** The top of the form: the header picture, the title and the description, in the form's colour. */
export default function HeaderCard({ form, draft, editable, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const header = useFormHeader(form._id);
  const { percent, onUploadProgress, reset } = useUploadProgress();
  const { enqueueSnackbar } = useSnackbar();
  const headerUrl = form.theme.header_file_id ? (form.pictures[form.theme.header_file_id]?.url ?? null) : null;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      await header.mutateAsync({ file, onUploadProgress });
    } catch (error) {
      enqueueSnackbar((error as Error).message || "Couldn't change the header picture", { variant: "error" });
    } finally {
      reset();
      if (input.current) input.current.value = "";
    }
  };

  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, overflow: "hidden", bgcolor: "background.paper" }}>
      {(headerUrl || editable) && (
        <Box
          sx={{
            position: "relative",
            height: { xs: 96, sm: 140 },
            bgcolor: headerUrl ? "action.hover" : form.theme.accent,
            backgroundImage: headerUrl ? `url("${headerUrl}")` : "none",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
          role={headerUrl ? "img" : undefined}
          aria-label={headerUrl ? "Header picture" : undefined}
        >
          {editable && (
            <Stack direction="row" spacing={1} sx={{ position: "absolute", right: 8, bottom: 8 }}>
              <Button
                size="small"
                startIcon={<ImageOutlinedIcon />}
                onClick={() => input.current?.click()}
                disabled={header.isPending}
                sx={{ ...overlayButtonSx.dark, minHeight: 36 }}
              >
                {headerUrl ? "Change header picture" : "Add header picture"}
              </Button>
              {headerUrl && (
                <Button
                  size="small"
                  onClick={() => header.mutate({ file: null })}
                  disabled={header.isPending}
                  sx={{ ...overlayButtonSx.dark, minHeight: 36 }}
                >
                  Remove
                </Button>
              )}
            </Stack>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            aria-label="Header picture"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </Box>
      )}
      {percent !== null && (
        <Box sx={{ px: 3, pt: 1.5 }}>
          <UploadProgress percent={percent} label="picture" />
        </Box>
      )}
      <Stack spacing={1} sx={{ p: { xs: 2, sm: 3 }, borderTop: 4, borderColor: form.theme.accent }}>
        {editable ? (
          <>
            <TextField
              variant="standard"
              label="Form title"
              value={draft.name}
              onChange={(e) => onChange({ name: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 300, style: { fontSize: "1.75rem", fontWeight: 600 } } }}
            />
            <TextField
              variant="standard"
              label="Description"
              value={draft.description}
              onChange={(e) => onChange({ description: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
              multiline
            />
          </>
        ) : (
          <>
            <Typography variant="h5" component="h2">
              {draft.name}
            </Typography>
            {draft.description && (
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
                {draft.description}
              </Typography>
            )}
          </>
        )}
      </Stack>
    </Box>
  );
}
