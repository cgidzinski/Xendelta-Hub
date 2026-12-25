import { useState } from "react";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import UploadOutlinedIcon from "@mui/icons-material/UploadOutlined";
import {
  BACKGROUND_FITS,
  BACKGROUND_UPLOAD_LIMIT,
  MAX_BACKGROUND_DIM,
  parseQuickLinkUrl,
  type BackgroundFit,
  type XenStartConfig,
} from "@shared/xenstart";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { SelectField, SliderField } from "./fields";

const fitLabels: Record<BackgroundFit, string> = {
  cover: "Fill the screen",
  contain: "Fit the whole image",
  fill: "Stretch",
  none: "Actual size",
};

interface Props {
  background: XenStartConfig["background"];
  hasImage: boolean;
  edit: EditXenStart;
}

export default function BackgroundSettings({ background, hasImage, edit }: Props) {
  /** What is being typed, until it is used. */
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const set = (patch: Partial<XenStartConfig["background"]>, key: string, file?: File) =>
    edit((config) => ({ ...config, background: { ...config.background, ...patch } }), { key, background: file });

  const applyUrl = () => {
    const url = draft?.trim();
    if (url === undefined || url === background.url) return setDraft(undefined);
    if (url && parseQuickLinkUrl(url)?.protocol !== "https:")
      return setError("Enter an address starting with https://");
    // Emptying the field removes the image it named. An uploaded one has its own button.
    if (url) set({ url, imageId: null }, "background");
    else set({ url: "" }, "background");
    setDraft(undefined);
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        <Button component="label" variant="outlined" startIcon={<UploadOutlinedIcon />}>
          Upload image
          <Box
            component="input"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            aria-label="Upload background image"
            sx={{ position: "absolute", width: "1px", height: "1px", clipPath: "inset(50%)", overflow: "hidden" }}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              if (file.size > BACKGROUND_UPLOAD_LIMIT) return setError("Choose an image under 10 MB.");
              setError("");
              setDraft(undefined);
              set({ url: "" }, "background", file);
            }}
          />
        </Button>
        {hasImage && (
          <Button
            onClick={() => {
              setError("");
              setDraft(undefined);
              set({ url: "", imageId: null }, "background");
            }}
          >
            Remove image
          </Button>
        )}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        An uploaded image counts toward your storage.
      </Typography>
      <TextField
        label="Or use an image address"
        placeholder="https://example.com/photo.jpg"
        size="small"
        value={draft ?? background.url}
        onChange={(event) => {
          setDraft(event.target.value);
          setError("");
        }}
        onBlur={applyUrl}
        onKeyDown={(event) => event.key === "Enter" && applyUrl()}
        error={!!error}
        helperText={error || undefined}
        slotProps={{ htmlInput: { inputMode: "url", maxLength: 2048 } }}
      />
      {hasImage && (
        <>
          <SelectField
            label="Image size"
            value={background.fit}
            options={BACKGROUND_FITS}
            labels={fitLabels}
            onChange={(fit) => set({ fit }, "fit")}
          />
          <SliderField
            label="Dim the image"
            unit="%"
            value={background.dim}
            max={MAX_BACKGROUND_DIM}
            step={1}
            onChange={(dim) => set({ dim }, "dim")}
          />
        </>
      )}
    </Stack>
  );
}
