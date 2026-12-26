import { useState } from "react";
import { Box } from "@mui/material";
import LinkIcon from "@mui/icons-material/Link";
import { fallbackIconUrl, parseQuickLinkUrl } from "@shared/xenstart";

interface Props {
  /** The website the icon is of. */
  site?: string;
  /** The icon that was found for it. */
  url?: string;
  size?: number;
  /** The icon that was found didn't load. */
  onBroken?: () => void;
}

/** A website's icon: the one that was found, or the one at its usual place, or a plain link icon. */
export default function LinkIconImage({ site, url, size = 20, onBroken }: Props) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const iconSx = { width: size, height: size, maxWidth: "75%", objectFit: "contain" } as const;
  const found = parseQuickLinkUrl(url ?? "")?.href;
  const src = [found, parseQuickLinkUrl(site ?? "") && fallbackIconUrl(site!)].find(
    (icon) => icon && !failed.includes(icon),
  );
  if (!src) return <LinkIcon sx={iconSx} aria-hidden />;
  return (
    <Box
      key={src}
      component="img"
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => {
        setFailed([...failed, src]);
        if (src === found) onBroken?.();
      }}
      sx={iconSx}
    />
  );
}
