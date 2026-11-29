import type { ReactNode } from "react";
import { Box, Card, Divider, Typography } from "@mui/material";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import type { Pictures } from "../../../../hooks/xenforms/useXenForms";

interface Props {
  name: string;
  description?: string;
  accent: string;
  headerFileId: string | null;
  pictures: Pictures;
  /** A line under a divider: who is answering, and that * marks a required question. */
  footer?: ReactNode;
}

/** The top of a form: its header picture, an accent edge, the title and description. */
export default function FormHeaderCard({ name, description, accent, headerFileId, pictures, footer }: Props) {
  const header = headerFileId ? pictures[headerFileId] : undefined;
  return (
    <>
      {header && (
        <Box
          component="img"
          src={header.url}
          alt=""
          sx={{ display: "block", width: "100%", aspectRatio: "4 / 1", objectFit: "cover", borderRadius: 2 }}
        />
      )}
      <Card sx={{ ...cardSx, borderTop: 8, borderTopColor: accent, p: { xs: 2, sm: 3 } }}>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: "1.5rem", sm: "2rem" }, textWrap: "balance" }}>
          {name || "Untitled form"}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line", mt: 1, lineHeight: 1.6 }}>
            {description}
          </Typography>
        )}
        {footer && (
          <>
            <Divider sx={{ my: 1.5 }} />
            {footer}
          </>
        )}
      </Card>
    </>
  );
}
