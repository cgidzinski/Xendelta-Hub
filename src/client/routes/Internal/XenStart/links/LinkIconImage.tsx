import { useState } from "react";
import { Box } from "@mui/material";
import LinkIcon from "@mui/icons-material/Link";
import { fallbackIconUrl, isSiteIcon, parseQuickLinkUrl } from "@shared/xenstart";
import { RADIUS } from "../../../../theme";
import { siteIcon } from "./siteIcons";

interface Props {
  /** The website the icon is of. */
  site?: string;
  /** What the link is called. */
  label?: string;
  /** The icon that was found for it, or chosen. */
  url?: string;
  /** The person chose the icon, so it comes before the one that ships with the app. */
  own?: boolean;
  size?: number;
  /** The icon that was found or chosen didn't load. */
  onBroken?: () => void;
}

const LETTER_COLORS = ["primary", "success", "info", "warning", "error"] as const;

/** A website's first letter, on a color that is always the same for that website. */
function Letter({ site, label, size }: { site: URL; label?: string; size: number }) {
  const host = site.hostname.replace(/^www\./, "");
  const [letter] = (label?.trim() || host).match(/[\p{L}\p{N}]/u) ?? ["?"];
  const color = LETTER_COLORS[[...host].reduce((sum, char) => sum + char.charCodeAt(0), 0) % LETTER_COLORS.length];
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: RADIUS.sm,
        bgcolor: `${color}.main`,
        color: `${color}.contrastText`,
        fontSize: size * 0.6,
        fontWeight: 500,
        lineHeight: 1,
      }}
    >
      {letter.toUpperCase()}
    </Box>
  );
}

/** A link's icon: the chosen one, one that ships with the app, the website's own, or else its first letter. */
export default function LinkIconImage({ site, label, url, own = false, size = 20, onBroken }: Props) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const iconSx = { width: size, height: size, maxWidth: "75%", objectFit: "contain" } as const;
  const parsed = parseQuickLinkUrl(site ?? "");
  const found = url && isSiteIcon(url) ? url : parseQuickLinkUrl(url ?? "")?.href;
  const shipped = parsed && siteIcon(parsed.href, label);
  const src = [...(own ? [found, shipped] : [shipped, found]), parsed && fallbackIconUrl(parsed)].find(
    (icon) => icon && !failed.includes(icon),
  );
  if (!src) return parsed ? <Letter site={parsed} label={label} size={size} /> : <LinkIcon sx={iconSx} aria-hidden />;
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
