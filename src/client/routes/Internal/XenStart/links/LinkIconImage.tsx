import { useState } from "react";
import { Box } from "@mui/material";
import LinkIcon from "@mui/icons-material/Link";

export default function LinkIconImage({ url, size = 20 }: { url?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const iconSx = { width: size, height: size, maxWidth: "75%", objectFit: "contain" } as const;
  if (failed || !url) return <LinkIcon sx={iconSx} aria-hidden />;
  return (
    <Box
      component="img"
      src={url}
      alt=""
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      sx={iconSx}
    />
  );
}
