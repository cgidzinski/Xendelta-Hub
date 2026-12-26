import { alpha, type Theme } from "@mui/material/styles";

/** An outlined group of rows on the meal plan pages. */
export const planGroupSx = {
  bgcolor: (theme: Theme) => alpha(theme.palette.text.primary, 0.04),
  border: 1,
  borderColor: "divider",
  borderRadius: 2,
} as const;

/** The square that stands for a meal: tinted for a recipe. */
export const mealTileSx = {
  width: 44,
  height: 44,
  flexShrink: 0,
  borderRadius: 2,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "primary.main",
  bgcolor: (theme: Theme) => alpha(theme.palette.primary.main, 0.16),
} as const;

/** The bar that keeps a page's main action in reach at the bottom of the screen. */
export const bottomBarSx = {
  position: "sticky",
  bottom: 0,
  zIndex: 2,
  mt: 2,
  mx: { xs: -1.5, sm: 0 },
  px: { xs: 1.5, sm: 0 },
  pt: 1.25,
  pb: { xs: "max(14px, env(safe-area-inset-bottom))", sm: 1.5 },
  bgcolor: "background.default",
  borderTop: 1,
  borderColor: "divider",
} as const;
