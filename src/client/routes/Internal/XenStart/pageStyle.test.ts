import { describe, expect, it } from "vitest";
import { applyPreset, DEFAULT_STYLE, type XenStartStyle } from "@shared/xenstartStyle";
import { DEFAULT_BACKGROUND_DIM } from "@shared/xenstart";
import { createAppTheme, RADIUS } from "../../../theme";
import { fixReadability, pageSx, pageTextColor, pageTheme, readability } from "./pageStyle";

const readable = { cards: true, accent: true, page: true };
const plain = { image: false, dim: DEFAULT_BACKGROUND_DIM };
const photo = { image: true, dim: DEFAULT_BACKGROUND_DIM };
const styled = (card: Partial<XenStartStyle["card"]>, text: Partial<XenStartStyle["text"]> = {}): XenStartStyle => ({
  ...DEFAULT_STYLE,
  card: { ...DEFAULT_STYLE.card, ...card },
  text: { ...DEFAULT_STYLE.text, ...text },
});

describe.each(["dark", "light"] as const)("the page's style in the %s theme", (mode) => {
  const base = createAppTheme(mode);

  it("is the app's own look until something is changed", () => {
    const { palette, typography, shape } = pageTheme(base, DEFAULT_STYLE);
    expect(typography).toEqual(base.typography);
    expect(shape).toEqual(base.shape);
    expect({ ...palette, background: null }).toEqual({ ...base.palette, background: null });
    expect(palette.background.default).toBe(base.palette.background.default);
    expect(palette.background.paper).toMatch(/^rgba\(\d+, \d+, \d+, 1\)$/);
    expect(pageSx(base, DEFAULT_STYLE, plain)).toEqual({
      color: base.palette.text.primary,
      fontFamily: base.typography.fontFamily,
    });
  });

  it("carries the person's choices", () => {
    const theme = pageTheme(base, {
      ...styled({ color: "#102030", opacity: 45, border: false, radius: "xl" }, { color: "#fafafa", scale: "large" }),
      accent: "#ff8800",
    });
    expect(theme.palette.background.paper).toBe("rgba(16, 32, 48, 0.45)");
    expect(theme.palette.divider).toBe("transparent");
    expect(theme.palette.text.primary).toBe("#fafafa");
    expect(theme.palette.primary.main).toBe("#ff8800");
    expect(theme.typography.body2.fontSize).toBe("calc(0.875rem * 1.15)");
    expect(Number(theme.shape.borderRadius) * RADIUS.lg).toBe(10);
  });

  it("doesn't warn about the defaults, with or without a picture", () => {
    for (const ground of [plain, photo]) {
      expect(readability(base, DEFAULT_STYLE, ground)).toEqual(readable);
    }
  });

  it("only uses the text color straight on the page where it can be read", () => {
    const { common, text } = base.palette;
    const [readable, unreadable] = mode === "dark" ? [common.white, common.black] : [common.black, common.white];
    expect(pageTextColor(base, styled({}, { color: readable }), plain)).toBe(readable);
    expect(pageTextColor(base, styled({}, { color: unreadable }), plain)).toBe(text.primary);
  });

  it.each<[string, XenStartStyle, typeof plain]>([
    ["cards that don't go with the theme", styled({ color: mode === "dark" ? "#ffffff" : "#203040" }), plain],
    [
      "an accent the color of the cards",
      { ...styled({ color: "#203040" }, { color: "#ffffff" }), accent: "#304050" },
      plain,
    ],
    ["text the color of the cards", styled({ color: "#808080" }, { color: "#888888" }), plain],
    ["clear cards on a photo that isn't dimmed", applyPreset(DEFAULT_STYLE, "minimal"), { image: true, dim: 0 }],
    ["glass on a photo that isn't dimmed", applyPreset(DEFAULT_STYLE, "glass"), { image: true, dim: 0 }],
  ])("fixes %s", (_name, style, ground) => {
    const fixed = fixReadability(base, style, ground);
    expect(readability(base, style, ground)).not.toEqual(readable);
    expect(readability(base, fixed.style, { ...ground, dim: fixed.dim })).toEqual(readable);
    expect(fixed.style.card.color).toBe(style.card.color);
  });
});
