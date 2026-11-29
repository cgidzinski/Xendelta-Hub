import { Box, Typography } from "@mui/material";

/** The line under a form's title: who is answering, then "* Required". */
export default function RequiredNote({ who }: { who: string }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ display: "flex", flexWrap: "wrap", columnGap: 1 }}>
      <span>{who}</span>
      <Box component="span" sx={{ color: "error.main" }}>
        * Required
      </Box>
    </Typography>
  );
}
