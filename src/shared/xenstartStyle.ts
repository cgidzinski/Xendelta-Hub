// How a person has restyled their start page. Every colour is null until they pick one, and null means "the theme's own",
// so the defaults look the same as an unstyled page in both the light and the dark theme.

export const CARD_RADII = ["sm", "md", "lg", "xl", "pill"] as const;
export const TEXT_FONTS = ["roboto", "system", "serif", "mono"] as const;
export const CLOCK_FONTS = ["inherit", ...TEXT_FONTS] as const;
export const CLOCK_WEIGHTS = [300, 400, 500, 700] as const;
export const TEXT_SCALES = ["small", "default", "large", "xl"] as const;
export const TILE_SHAPES = ["rounded", "square", "circle"] as const;
export const OPACITY_STEP = 5;

export type CardRadius = (typeof CARD_RADII)[number];
export type TextFont = (typeof TEXT_FONTS)[number];
export type ClockFont = (typeof CLOCK_FONTS)[number];
export type TextScale = (typeof TEXT_SCALES)[number];
export type TileShape = (typeof TILE_SHAPES)[number];

/** "#rrggbb", or null for the theme's colour. */
export type StyleColor = string | null;
export const STYLE_COLOR = /^#[0-9a-f]{6}$/i;

export interface XenStartStyle {
  /** `opacity` is a percentage: 0 is fully transparent. */
  card: {
    color: StyleColor;
    opacity: number;
    blur: boolean;
    border: boolean;
    borderColor: StyleColor;
    radius: CardRadius;
  };
  text: { font: TextFont; scale: TextScale; color: StyleColor };
  accent: StyleColor;
  clock: { font: ClockFont; weight: (typeof CLOCK_WEIGHTS)[number] };
  /** A "rounded" tile takes the cards' corner radius. */
  tiles: { labels: boolean; shape: TileShape };
}

export const DEFAULT_STYLE: XenStartStyle = {
  card: { color: null, opacity: 100, blur: false, border: true, borderColor: null, radius: "lg" },
  text: { font: "roboto", scale: "default", color: null },
  accent: null,
  clock: { font: "inherit", weight: 500 },
  tiles: { labels: true, shape: "rounded" },
};

export const STYLE_PRESETS = ["default", "glass", "minimal"] as const;
export type StylePreset = (typeof STYLE_PRESETS)[number];

/** Glass and Minimal change the cards and leave the text and colours alone; Default resets everything. */
export function applyPreset(style: XenStartStyle, preset: StylePreset): XenStartStyle {
  if (preset === "default") return structuredClone(DEFAULT_STYLE);
  const card =
    preset === "glass"
      ? { opacity: 45, blur: true, border: true, radius: "xl" as const }
      : { opacity: 0, blur: false, border: false };
  return { ...style, card: { ...style.card, ...card } };
}

/** Whether nothing is restyled. The fields are compared one by one: their order depends on where the config came from. */
export function isDefaultStyle(style: XenStartStyle): boolean {
  const same = (a: unknown, b: unknown): boolean =>
    a && b && typeof a === "object" && typeof b === "object"
      ? Object.entries(a).every(([key, value]) => same(value, (b as Record<string, unknown>)[key]))
      : a === b;
  return same(DEFAULT_STYLE, style);
}
