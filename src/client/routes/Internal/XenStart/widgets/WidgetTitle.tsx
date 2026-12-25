import { Typography } from "@mui/material";

/** The title a person gave a widget that has no heading of its own. */
export default function WidgetTitle({ title }: { title: string }) {
  if (!title) return null;
  return (
    <Typography component="h2" variant="subtitle1" sx={{ mb: 1, textAlign: "center", overflowWrap: "anywhere" }}>
      {title}
    </Typography>
  );
}
