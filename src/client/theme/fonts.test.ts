import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { createAppTheme, FONT_MONO, FONT_SANS } from "./index";

// The app's fonts: Roboto ships with the app (it used to be named but never loaded, so people saw Helvetica or Arial),
// and code uses one monospace stack (a bare `monospace` is Courier on many systems).

const CLIENT = join(__dirname, "..");
const fontsource = (file: string) =>
  readFileSync(join(__dirname, "../../../node_modules/@fontsource-variable/roboto", file), "utf8");

describe("fonts", () => {
  it("the theme uses the bundled Roboto first", () => {
    for (const mode of ["dark", "light"] as const) {
      expect(createAppTheme(mode).typography.fontFamily).toBe(FONT_SANS);
    }
    expect(FONT_SANS.startsWith('"Roboto Variable"')).toBe(true);
    expect(FONT_MONO.endsWith("monospace")).toBe(true);
  });

  it("the bundled font is the family the theme names, with every weight the theme uses", () => {
    for (const file of ["wght.css", "wght-italic.css"]) {
      const css = fontsource(file);
      expect(css).toContain("font-family: 'Roboto Variable'");
      expect(css).toContain("font-weight: 100 900");
    }
  });

  it("the theme provider loads the upright and italic faces", () => {
    const provider = readFileSync(join(__dirname, "AppThemeProvider.tsx"), "utf8");
    expect(provider).toContain('import "@fontsource-variable/roboto/wght.css"');
    expect(provider).toContain('import "@fontsource-variable/roboto/wght-italic.css"');
  });

  it("pages take fonts from FONT_SANS / FONT_MONO, not a hand-written font-family", () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
      }
      return out;
    };
    const offenders = walk(CLIENT)
      .filter((file) => !file.endsWith(join("theme", "index.ts")))
      .filter((file) => /fontFamily:\s*["'`]/.test(readFileSync(file, "utf8")))
      .map((file) => relative(CLIENT, file));
    expect(offenders).toEqual([]);
  });
});
