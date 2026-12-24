import { Typography } from "@mui/material";
import type { ReactNode } from "react";
import type { SxProps, Theme } from "@mui/material";
import { sectionLabelSx } from "./surfaceStyles";

/** Uppercase, de-emphasised label above a group of content. */
export default function SectionLabel({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Typography
      variant="caption"
      sx={
        {
          ...sectionLabelSx,
          // XenStart sets this where labels sit on a person's own background instead of the page's.
          color: (theme: Theme) => `var(--section-label-color, ${theme.palette.text.disabled})`,
          mb: 1,
          ...sx,
        } as SxProps<Theme>
      }
    >
      {children}
    </Typography>
  );
}
