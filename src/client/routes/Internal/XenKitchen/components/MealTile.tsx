import { Box } from "@mui/material";
import { alpha, type Theme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import NotesIcon from "@mui/icons-material/Notes";
import { CategoryIconView } from "./kitchenIcons";

interface MealTileProps {
  /** A recipe, a meal that is only text ("Leftovers"), or a place to plan something. */
  kind: "recipe" | "text" | "empty";
  /** The recipe's first photo. Without one, its category's icon stands in. */
  photo?: string | null;
  /** The colour and icon of the recipe's category. */
  color?: string | null;
  icon?: string | null;
}

/** The small picture of a meal. */
export default function MealTile({ kind, photo, color, icon }: MealTileProps) {
  const ink = (t: Theme) => color || t.palette.primary.main;
  return (
    <Box
      component="span"
      aria-hidden
      sx={{
        width: 52,
        height: 52,
        flexShrink: 0,
        borderRadius: 2,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        ...(kind === "recipe"
          ? {
              color: ink,
              background: (t: Theme) => `linear-gradient(135deg, ${alpha(ink(t), 0.4)}, ${alpha(ink(t), 0.12)})`,
            }
          : { color: "text.secondary", bgcolor: "action.hover" }),
      }}
    >
      {kind === "empty" ? (
        <AddIcon />
      ) : kind === "text" ? (
        <NotesIcon />
      ) : photo ? (
        <Box
          component="img"
          src={photo}
          alt=""
          loading="lazy"
          sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        <CategoryIconView icon={icon ?? undefined} />
      )}
    </Box>
  );
}
