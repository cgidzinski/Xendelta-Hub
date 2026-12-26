import { useCallback, useState } from "react";
import { Box, alpha } from "@mui/material";
import type { BackgroundFit } from "@shared/xenstart";

interface Props {
  url?: string;
  blob?: Blob;
  fit: BackgroundFit;
  /** Percent of the page's colour laid over the image. */
  dim: number;
}

/** The picture behind the page. */
export default function BackgroundImage({ url, blob, fit, dim }: Props) {
  const source = blob ?? url;
  const [failed, setFailed] = useState<Blob | string>();
  const attachBlob = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image || !blob) return;
      const objectUrl = URL.createObjectURL(blob);
      image.src = objectUrl;
      return () => URL.revokeObjectURL(objectUrl);
    },
    [blob],
  );
  if (!source || failed === source) return null;

  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        pointerEvents: "none",
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          bgcolor: (theme) => alpha(theme.palette.background.default, dim / 100),
        },
      }}
    >
      <Box
        component="img"
        ref={attachBlob}
        src={blob ? undefined : url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(source)}
        sx={{ display: "block", width: "100%", height: "100%", objectFit: fit, objectPosition: "center" }}
      />
    </Box>
  );
}
