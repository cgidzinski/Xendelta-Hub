import { describe, it, expect } from "vitest";
import { decomposeColor } from "@mui/material/styles";
import { flatten, ratio } from "./contrast";
import { createAppTheme, RAISED, type ThemeMode } from "./index";

// WCAG 2.2 AA: 4.5:1 for text, 3:1 for a control's edge.

const MODES: ThemeMode[] = ["dark", "light"];

describe.each(MODES)("%s theme contrast", (mode) => {
  const theme = createAppTheme(mode);
  const p = theme.palette;
  const grounds = { page: p.background.default, card: p.background.paper, menu: RAISED[mode] };

  it.each(Object.entries(grounds))("text levels pass 4.5:1 on the %s ground", (_name, ground) => {
    expect(ratio(p.text.primary, ground)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(p.text.secondary, ground)).toBeGreaterThanOrEqual(4.5);
    // text.disabled colours every SectionLabel and EmptyState icon, so it is content, not just disabled controls.
    expect(ratio(p.text.disabled, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("brand and state colours pass 4.5:1 as text on cards and menus", () => {
    for (const c of [p.primary.main, p.error.main, p.warning.main, p.info.main, p.success.main]) {
      expect(ratio(c, grounds.card), c).toBeGreaterThanOrEqual(4.5);
      expect(ratio(c, grounds.menu), c).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("a contained primary button's label passes 4.5:1", () => {
    expect(ratio(p.primary.contrastText, p.primary.main)).toBeGreaterThanOrEqual(4.5);
  });

  it("primary text on a selected row passes 4.5:1", () => {
    const selected = flatten(
      `rgba(${decomposeColor(p.primary.main).values.slice(0, 3).join(", ")}, 0.14)`,
      grounds.card,
    );
    expect(ratio(p.primary.main, selected)).toBeGreaterThanOrEqual(4.5);
  });

  it("input outlines pass 3:1", () => {
    const overrides = theme.components?.MuiOutlinedInput?.styleOverrides as { notchedOutline: { borderColor: string } };
    for (const ground of Object.values(grounds)) {
      expect(ratio(overrides.notchedOutline.borderColor, ground)).toBeGreaterThanOrEqual(3);
    }
  });

  it("an unchecked switch track passes 3:1", () => {
    const overrides = theme.components?.MuiSwitch?.styleOverrides as { track: { opacity: number } };
    const track = mode === "light" ? "rgba(0, 0, 0, OPACITY)" : "rgba(255, 255, 255, OPACITY)";
    const color = track.replace("OPACITY", String(overrides.track.opacity));
    expect(ratio(color, grounds.card)).toBeGreaterThanOrEqual(3);
  });
});
