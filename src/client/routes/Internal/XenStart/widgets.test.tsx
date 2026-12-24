import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@mui/material/styles";
import { defaultXenStartConfig } from "@shared/xenstart";
import { DEFAULT_STYLE } from "@shared/xenstartStyle";
import { createAppTheme } from "../../../theme";
import QuickLinks from "./links/QuickLinks";
import SearchWidget from "./widgets/SearchWidget";
import Clock from "./widgets/Clock";

const render = (element: ReactElement) =>
  renderToStaticMarkup(<ThemeProvider theme={createAppTheme("light")}>{element}</ThemeProvider>);
const { links, clock, search } = defaultXenStartConfig();
const docs = { id: "docs", label: "Docs", url: "https://docs.example.com", slot: 2 };

describe("quick links", () => {
  const quickLinks = (props: Partial<React.ComponentProps<typeof QuickLinks>> = {}) =>
    render(
      <QuickLinks
        links={{ ...links, items: [docs] }}
        tiles={DEFAULT_STYLE.tiles}
        editing={false}
        onEdit={() => {}}
        onMove={() => {}}
        {...props}
      />,
    );

  it("asks for the first link instead of showing empty boxes", () => {
    expect(quickLinks({ links })).toContain("Add your first link");
  });

  it("shows no empty spots except while customizing", () => {
    expect(quickLinks()).not.toContain("Add link to spot");
    expect(quickLinks()).toContain('href="https://docs.example.com"');
    expect(quickLinks({ editing: true }).match(/Add link to spot/g)).toHaveLength(11);
  });

  it("still names a link whose title is hidden", () => {
    const html = quickLinks({ tiles: { labels: false, shape: "circle" } });
    expect(html).toContain('aria-label="Docs"');
    expect(html).not.toContain(">Docs<");
  });
});

describe("the search box", () => {
  it("names the engine, and offers the others unless that is turned off", () => {
    const settings = { ...search, engine: "kagi" };
    const html = render(<SearchWidget settings={settings} inactive={false} />);
    expect(html).toContain('placeholder="Search with Kagi"');
    expect(html).toContain('aria-label="Search engine: Kagi"');
    const without = render(<SearchWidget settings={{ ...settings, switcher: false }} inactive={false} />);
    expect(without).not.toContain("Search engine:");
  });
});

describe("the clock", () => {
  const text = (options: Partial<typeof clock>) =>
    render(<Clock clock={{ ...clock, format: "24-hour", ...options }} style={DEFAULT_STYLE} />).replace(
      /<style[^>]*>.*?<\/style>|<[^>]+>/g,
      " ",
    );

  it("shows seconds and the date only when asked to", () => {
    expect(text({})).toMatch(/\d\d:\d\d:\d\d/);
    expect(text({ seconds: false })).not.toMatch(/\d\d:\d\d:\d\d/);
    expect(text({ seconds: false, date: true })).toMatch(/day/);
  });
});
