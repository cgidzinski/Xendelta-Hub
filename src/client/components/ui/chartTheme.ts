import type { Theme } from "@mui/material/styles";

// Recharts elements take literal colors, not theme tokens, so every chart resolves its chrome (axes, grid, hover,
// tooltip) through this once, from whichever mode is active. Shared by XenBudget's reports and XenForms' summary.
export function chartTheme(theme: Theme) {
  return {
    axis: { stroke: theme.palette.text.secondary, fontSize: 12 } as const,
    grid: theme.palette.divider,
    cursor: { fill: theme.palette.action.hover },
    tooltipStyle: {
      contentStyle: {
        background: theme.palette.background.paper,
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: 8,
      },
      labelStyle: { color: theme.palette.text.secondary },
    },
    labelFill: theme.palette.text.secondary,
  };
}
