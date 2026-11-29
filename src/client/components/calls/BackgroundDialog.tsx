import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Button, ButtonBase, Typography } from "@mui/material";
import type { Theme } from "@mui/material/styles";
import BlockIcon from "@mui/icons-material/Block";
import BlurOnIcon from "@mui/icons-material/BlurOn";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import { useSnackbar } from "notistack";
import { useCall } from "../../contexts/CallContext";
import { RADIUS } from "../../theme";
import ResponsiveDialog from "../ui/ResponsiveDialog";
import SectionLabel from "../ui/SectionLabel";
import {
  BACKGROUND_LABELS,
  backgroundSupport,
  CAMERA_BACKGROUNDS,
  type CameraBackground,
} from "../../utils/cameraBackground";
import { loadOwnPicture, saveOwnPicture } from "../../utils/backgroundPictures";

/** The swatch for a built-in picture, in the same colours it is painted in (utils/backgroundPictures). */
const presetSwatch = (choice: CameraBackground) => (t: Theme) =>
  choice === "image-blue"
    ? `linear-gradient(45deg, ${t.palette.primary.dark}, ${t.palette.primary.light})`
    : `linear-gradient(45deg, ${t.palette.grey[800]}, ${t.palette.grey[500]})`;

/** Pick what goes behind you on camera: nothing, a blur, a plain picture or one of your own (kept on this device). */
export default function BackgroundDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { background, setBackground, cameraOn, local } = useCall();
  const { enqueueSnackbar } = useSnackbar();
  // Worked out once the dialog opens (it opens a WebGL context the first time).
  const support = open ? backgroundSupport() : "ok";
  const [own, setOwn] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLVideoElement>(null);

  // A thumbnail of your own picture, if you have one.
  const [ownVersion, setOwnVersion] = useState(0);
  useEffect(() => {
    if (!open) return;
    let url: string | null = null;
    let live = true;
    void loadOwnPicture().then((blob) => {
      if (!live || !blob) return;
      url = URL.createObjectURL(blob);
      setOwn(url);
    });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, ownVersion]);

  const stream = cameraOn ? local.stream : null;
  useEffect(() => {
    if (preview.current) preview.current.srcObject = stream;
  }, [stream, open]);

  const choose = (choice: CameraBackground) => {
    if (choice === "image-own" && !own) {
      input.current?.click();
      return;
    }
    setBackground(choice);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setSaving(true);
    try {
      await saveOwnPicture(file);
      setOwnVersion((v) => v + 1);
      setBackground("image-own");
    } catch {
      enqueueSnackbar("Couldn't use that picture. Try a JPEG or PNG.", { variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const disabled = support !== "ok";

  return (
    <ResponsiveDialog open={open} onClose={onClose} title="Background" maxWidth="xs">
      {support === "unsupported" && (
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          This browser can't change your camera's background. Try a recent Chrome, Edge, Firefox or Safari.
        </Typography>
      )}
      {support === "slow" && (
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          This device is likely too slow to change your background during a call.
        </Typography>
      )}
      {!disabled && (
        <Box
          sx={{
            position: "relative",
            mb: 2,
            aspectRatio: "16 / 9",
            borderRadius: RADIUS.lg,
            border: 1,
            borderColor: "divider",
            overflow: "hidden",
            bgcolor: "background.default",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {stream ? (
            <Box
              component="video"
              ref={preview}
              autoPlay
              playsInline
              muted
              aria-label="Your camera"
              sx={{ width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" }}
            />
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ px: 3, textAlign: "center" }}>
              Your camera is off. What you pick here is used whenever you turn it on in a call.
            </Typography>
          )}
        </Box>
      )}
      <SectionLabel>Behind you</SectionLabel>
      <Box
        role="radiogroup"
        aria-label="Background"
        sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1 }}
      >
        {CAMERA_BACKGROUNDS.map((choice) => {
          let swatch: ReactNode;
          if (choice === "off") swatch = <BlockIcon color="action" />;
          else if (choice === "blur-light" || choice === "blur-strong")
            swatch = <BlurOnIcon color="action" fontSize={choice === "blur-strong" ? "large" : "medium"} />;
          else if (choice === "image-own")
            swatch = own ? (
              <Box component="img" src={own} alt="" sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <AddPhotoAlternateIcon color="action" />
            );
          const selected = background === choice;
          return (
            <ButtonBase
              key={choice}
              role="radio"
              aria-checked={selected}
              disabled={disabled || saving}
              onClick={() => choose(choice)}
              sx={{
                flexDirection: "column",
                alignItems: "stretch",
                gap: 0.5,
                p: 0.5,
                borderRadius: RADIUS.lg,
                border: 2,
                borderColor: selected ? "primary.main" : "transparent",
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <Box
                sx={{
                  aspectRatio: "16 / 10",
                  borderRadius: RADIUS.md,
                  border: 1,
                  borderColor: "divider",
                  overflow: "hidden",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: "action.hover",
                  backgroundImage: choice === "image-blue" || choice === "image-grey" ? presetSwatch(choice) : "none",
                }}
              >
                {swatch}
              </Box>
              <Typography variant="caption" noWrap>
                {BACKGROUND_LABELS[choice]}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 2, flexWrap: "wrap" }}>
        <Button
          variant="outlined"
          size="small"
          startIcon={<AddPhotoAlternateIcon />}
          disabled={disabled || saving}
          onClick={() => input.current?.click()}
        >
          {own ? "Change your picture" : "Use your own picture"}
        </Button>
        <Typography variant="caption" color="text.secondary">
          Your picture stays on this device.
        </Typography>
      </Box>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </ResponsiveDialog>
  );
}
