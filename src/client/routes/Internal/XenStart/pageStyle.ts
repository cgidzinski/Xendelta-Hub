import {
  alpha,
  createTheme,
  darken,
  getContrastRatio,
  lighten,
  type Theme,
  type TypographyVariantsOptions,
} from "@mui/material/styles";
import { MAX_BACKGROUND_DIM } from "@shared/xenstart";
import {
  OPACITY_STEP,
  type CardRadius,
  type TextFont,
  type TextScale,
  type TileShape,
  type XenStartStyle,
} from "@shared/xenstartStyle";
import { FONT_MONO, FONT_SANS, FONT_SERIF, FONT_SYSTEM, RADIUS } from "../../../theme";
import { flatten, ratio, toHex } from "../../../theme/contrast";

// A person's own style reaches the page as a theme for just the widgets, so the hub widgets, which already draw
// themselves from theme tokens, follow it without knowing about it. Anything left on the default keeps the app's token.

export const fonts: Record<TextFont, string> = {
  roboto: FONT_SANS,
  system: FONT_SYSTEM,
  serif: FONT_SERIF,
  mono: FONT_MONO,
};
export const textScales: Record<TextScale, number> = { small: 0.9, default: 1, large: 1.15, xl: 1.3 };
/** Corners in px. A card is no pill, so "pill" is as round as it can be without cutting off its content. */
export const cardRadii: Record<CardRadius, number> = { sm: 4, md: 6, lg: 8, xl: 10, pill: 24 };
export const tileRadii: Record<TileShape, number | string> = { rounded: RADIUS.lg, square: 0, circle: "50%" };

/** For surfaces that aren't a Card. Set on the page by pageSx. */
export const CARD_BLUR = "var(--xenstart-card-blur, none)";

/** The smallest contrast body text may have (WCAG AA). */
export const MIN_CONTRAST = 4.5;
/** And the smallest for the accent, which colours links, buttons and icons. */
export const MIN_ACCENT_CONTRAST = 3;

export function pageTheme(base: Theme, { card, text, accent }: XenStartStyle): Theme {
  const { palette } = base;
  const scale = textScales[text.scale];
  const typography: TypographyVariantsOptions = { fontFamily: fonts[text.font] };
  if (text.font !== "roboto" || scale !== 1) {
    for (const [variant, style] of Object.entries(base.typography)) {
      if (typeof style !== "object" || !("fontSize" in style)) continue;
      const { fontSize } = style as { fontSize: string };
      Object.assign(typography, {
        [variant]: {
          fontFamily: fonts[text.font],
          fontSize: scale === 1 ? fontSize : `calc(${fontSize} * ${scale})`,
        },
      });
    }
  }
  return createTheme(base, {
    palette: {
      background: { paper: alpha(card.color ?? palette.background.paper, card.opacity / 100) },
      divider: card.border ? (card.borderColor ?? palette.divider) : "transparent",
      ...(accent && { primary: palette.augmentColor({ color: { main: accent } }) }),
      ...(text.color && {
        text: { primary: text.color, secondary: alpha(text.color, 0.7), disabled: alpha(text.color, 0.6) },
        action: { hover: alpha(text.color, 0.08) },
      }),
    },
    // `borderRadius: 2` is a card's radius all over the app, in multiples of this.
    shape: { borderRadius: cardRadii[card.radius] / RADIUS.lg },
    typography,
    components: {
      MuiCard: { styleOverrides: { root: { borderRadius: cardRadii[card.radius], backdropFilter: CARD_BLUR } } },
      // Menus open over the page: see-through ones would be unreadable.
      MuiPopover: {
        styleOverrides: {
          paper: {
            backgroundColor: palette.background.paper,
            color: palette.text.primary,
            fontFamily: base.typography.fontFamily,
          },
        },
      },
    },
  } satisfies Parameters<typeof createTheme>[0]);
}

interface Ground {
  /** Whether there is a picture behind the page. */
  image: boolean;
  dim: number;
}

/** What can be behind the widgets. A picture can be any colour, so take its extremes under the dimming. */
const pageGrounds = ({ palette }: Theme, { image, dim }: Ground) =>
  image
    ? [palette.common.white, palette.common.black].map((c) => flatten(alpha(palette.background.default, dim / 100), c))
    : [palette.background.default];

const lowest = (color: string, grounds: string[]) => Math.min(...grounds.map((ground) => ratio(color, ground)));

/** Text straight on the page (the clock, headings): the chosen colour if it can be read there, or else the theme's. */
export function pageTextColor(base: Theme, style: XenStartStyle, ground: Ground): string {
  const { color } = style.text;
  return color && lowest(color, pageGrounds(base, ground)) >= MIN_CONTRAST ? color : base.palette.text.primary;
}

export function pageSx(base: Theme, style: XenStartStyle, ground: Ground) {
  const color = pageTextColor(base, style, ground);
  return {
    color,
    fontFamily: fonts[style.text.font],
    ...(style.card.blur && { "--xenstart-card-blur": "blur(12px)" }),
    ...(style.text.color && {
      "--section-label-color": color === style.text.color ? alpha(color, 0.6) : base.palette.text.disabled,
    }),
  };
}

/** What can be behind the text on a card. */
function cardGrounds(base: Theme, { card }: XenStartStyle, ground: Ground) {
  const color = alpha(card.color ?? base.palette.background.paper, card.opacity / 100);
  return pageGrounds(base, ground).map((behind) => flatten(color, behind));
}

/** Which text can be too hard to read: on the cards, in the accent color on them, or straight on the page. */
export function readability(base: Theme, style: XenStartStyle, ground: Ground) {
  const cards = cardGrounds(base, style, ground);
  return {
    cards: lowest(style.text.color ?? base.palette.text.primary, cards) >= MIN_CONTRAST,
    accent: lowest(style.accent ?? base.palette.primary.main, cards) >= MIN_ACCENT_CONTRAST,
    page: lowest(pageTextColor(base, style, ground), pageGrounds(base, ground)) >= MIN_CONTRAST,
  };
}

/** The accent, made lighter on dark cards or darker on light ones by as little as makes it readable. */
function readableAccent(base: Theme, style: XenStartStyle, ground: Ground): string | null {
  const cards = cardGrounds(base, style, ground);
  const main = style.accent ?? base.palette.primary.main;
  const { white, black } = base.palette.common;
  const shift = getContrastRatio(white, cards[0]) > getContrastRatio(black, cards[0]) ? lighten : darken;
  for (let step = 1; step <= 10; step++) {
    const color = shift(main, step / 10);
    if (lowest(color, cards) >= MIN_ACCENT_CONTRAST) return toHex(color);
  }
  return style.accent;
}

/**
 * The nearest readable settings: more dimming if text on the picture needs it, then light or dark text on the cards, and
 * more solid cards only when neither can be read. The accent keeps its hue.
 */
export function fixReadability(
  base: Theme,
  style: XenStartStyle,
  ground: Ground,
): { style: XenStartStyle; dim: number } {
  let { dim } = ground;
  while (dim < MAX_BACKGROUND_DIM && !readability(base, style, { ...ground, dim }).page) dim++;
  const dimmed = { ...ground, dim };
  const { common } = base.palette;
  const colors = [style.text.color, null, toHex(common.white), toHex(common.black)];
  for (let opacity = style.card.opacity; opacity <= 100; opacity += OPACITY_STEP) {
    for (const color of colors) {
      const next = { ...style, card: { ...style.card, opacity }, text: { ...style.text, color } };
      if (!readability(base, next, dimmed).cards) continue;
      if (!readability(base, next, dimmed).accent) next.accent = readableAccent(base, next, dimmed);
      if (readability(base, next, dimmed).accent) return { style: next, dim };
    }
  }
  return { style, dim };
}
