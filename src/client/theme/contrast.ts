import { decomposeColor, getContrastRatio, recomposeColor, rgbToHex } from "@mui/material/styles";

/** A colour as it looks on an opaque ground. MUI's getContrastRatio ignores alpha, so flatten translucent colours first. */
export function flatten(color: string, ground: string): string {
  const fg = decomposeColor(color);
  const bg = decomposeColor(ground);
  const a = fg.values.length > 3 ? Number(fg.values[3]) : 1;
  const [r, g, b] = [0, 1, 2].map((i) => Math.round(Number(fg.values[i]) * a + Number(bg.values[i]) * (1 - a)));
  return recomposeColor({ type: "rgb", values: [r, g, b] });
}

/** WCAG contrast of a (possibly translucent) colour on an opaque ground. */
export function ratio(color: string, ground: string): number {
  return getContrastRatio(flatten(color, ground), ground);
}

/** "#rrggbb" of an opaque colour, for a colour input. */
export const toHex = (color: string): string => rgbToHex(recomposeColor(decomposeColor(color)));
