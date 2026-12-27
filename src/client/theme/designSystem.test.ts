import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decomposeColor } from "@mui/material/styles";
import {
  createAppTheme,
  FONT_MONO,
  FONT_SANS,
  GEM_COLOR,
  PAGE_MAX_WIDTH,
  RADIUS,
  RAISED,
  type ThemeMode,
} from "./index";
import { CHART_COLORS } from "../components/ui/chartColors";

// docs/design-system/tokens.json is the design system people mock new screens from. The theme is the source of
// truth; this fails when the two drift, so a colour change updates both in the same PR.

interface Token {
  name: string;
  value: string | Record<string, string>;
}
interface Tokens {
  type: { families: Record<string, string>; fonts: { file: string }[] };
  color: { tokens: Token[] };
  radius: { tokens: Token[] };
  pageWidth: { tokens: Token[] };
}

const tokens = JSON.parse(readFileSync(join(__dirname, "../../../docs/design-system/tokens.json"), "utf8")) as Tokens;

function family(list: Token[]): Map<string, Token> {
  return new Map(list.map((t) => [t.name, t]));
}
const colors = family(tokens.color.tokens);

function value(name: string, mode: ThemeMode): string {
  const token = colors.get(name);
  if (!token) throw new Error(`docs/design-system/tokens.json has no "${name}" colour`);
  return typeof token.value === "string" ? token.value : (token.value[mode] ?? Object.values(token.value)[0]);
}

/** Compare colours by value, so "#fff" equals "#ffffff" and "rgba(0,0,0,.6)" equals "rgba(0, 0, 0, 0.6)". */
function norm(color: string): number[] {
  const values = decomposeColor(color).values.map(Number);
  return values.length === 3 ? [...values, 1] : values;
}

describe.each<ThemeMode>(["dark", "light"])("design system tokens match the %s theme", (mode) => {
  const p = createAppTheme(mode).palette;
  const outline = (
    createAppTheme(mode).components?.MuiOutlinedInput?.styleOverrides as { notchedOutline: { borderColor: string } }
  ).notchedOutline.borderColor;

  const expected: Record<string, string> = {
    "bg-default": p.background.default,
    "bg-paper": p.background.paper,
    "bg-raised": RAISED[mode],
    "text-primary": p.text.primary,
    "text-secondary": p.text.secondary,
    "text-disabled": p.text.disabled,
    divider: p.divider,
    "action-hover": p.action.hover,
    "action-selected": p.action.selected,
    primary: p.primary.main,
    "primary-light": p.primary.light,
    "primary-dark": p.primary.dark,
    "primary-contrast": p.primary.contrastText,
    secondary: p.secondary.main,
    "secondary-light": p.secondary.light,
    "secondary-dark": p.secondary.dark,
    error: p.error.main,
    warning: p.warning.main,
    info: p.info.main,
    success: p.success.main,
    "input-outline": outline,
    gem: GEM_COLOR,
  };

  it.each(Object.entries(expected))("%s", (name, themeValue) => {
    expect(norm(value(name, mode))).toEqual(norm(themeValue));
  });
});

describe("design system tokens match the shared constants", () => {
  it("chart colours", () => {
    CHART_COLORS.forEach((c, i) => expect(norm(value(`chart-${i + 1}`, "dark"))).toEqual(norm(c)));
  });

  it("radii (RADIUS is in 4px units)", () => {
    const radius = family(tokens.radius.tokens);
    for (const [key, units] of Object.entries(RADIUS)) {
      const px = key === "pill" ? `${units}px` : `${units * 4}px`;
      expect(radius.get(`radius-${key}`)?.value, key).toBe(px);
    }
  });

  it("font stacks, and the font files they list exist", () => {
    expect(tokens.type.families).toEqual({ sans: FONT_SANS, mono: FONT_MONO });
    for (const font of tokens.type.fonts) {
      expect(existsSync(join(__dirname, "../../../docs/design-system", font.file)), font.file).toBe(true);
    }
  });

  it("page widths", () => {
    const widths = family(tokens.pageWidth.tokens);
    const breakpoints = createAppTheme("dark").breakpoints.values;
    for (const [key, size] of Object.entries(PAGE_MAX_WIDTH)) {
      expect(widths.get(`page-${key}`)?.value, key).toBe(`${breakpoints[size]}px`);
    }
  });
});
