import type { ComponentProps, ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@mui/material/styles";
import { newWidget, type WidgetLayout, type WidgetOf } from "@shared/xenstart";
import { findEngine } from "@shared/xenstartSearch";
import { DEFAULT_STYLE } from "@shared/xenstartStyle";
import { createAppTheme } from "../../../theme";
import LinkIconImage from "./links/LinkIconImage";
import QuickLinks from "./links/QuickLinks";
import SearchWidget from "./widgets/SearchWidget";
import Clock from "./widgets/Clock";
import WidgetBoard from "./widgets/WidgetBoard";

const render = (element: ReactElement) =>
  renderToStaticMarkup(<ThemeProvider theme={createAppTheme("light")}>{element}</ThemeProvider>);
const textOf = (html: string) => html.replace(/<style[^>]*>.*?<\/style>|<[^>]+>/g, " ");
const docs = { id: "docs", label: "Docs", url: "https://docs.example.com", slot: 2 };

describe("quick links", () => {
  const quickLinks = (group: Partial<WidgetOf<"links">> = {}, editing = false) =>
    render(
      <QuickLinks
        group={newWidget("links", "links", { items: [docs], ...group })}
        editing={editing}
        customizing={editing}
        onAdd={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
        onMove={() => {}}
        onReceiver={() => {}}
      />,
    );

  it("keeps a link in its box, with every other box there too", () => {
    const boxes = (html: string) => [...html.matchAll(/data-link="(\w+)"/g)].map(([, link]) => link).join(" ");
    for (const editing of [false, true]) {
      const html = quickLinks({ columns: 4, rows: 2 }, editing);
      expect(boxes(html)).toBe("empty empty docs empty empty empty empty empty");
      // Only in edit mode is there something to click in an empty one.
      expect(html.includes('aria-label="Add link in row 2, column 1"')).toBe(editing);
    }
  });

  it("are links until they are edited", () => {
    expect(quickLinks()).toContain('href="https://docs.example.com"');
    expect(quickLinks({}, true)).not.toContain("<a ");
    expect(quickLinks({}, true)).toContain('aria-label="Edit Docs"');
  });

  it("still names a link whose title is hidden, as it always is on a small tile", () => {
    expect(quickLinks()).toContain(">Docs<");
    for (const group of [{ labels: false, shape: "circle" }, { tileSize: "small" }] as const) {
      const html = quickLinks(group);
      expect(html).toContain('aria-label="Docs"');
      expect(html).not.toContain(">Docs<");
    }
  });
});

it("the search box names its engine", () => {
  const html = render(
    <SearchWidget engine={findEngine([], "kagi")} newTab={false} width={550} first inactive={false} />,
  );
  expect(html).toContain('placeholder="Search with Kagi"');
  expect(html).not.toContain("<button");
});

it("the search box has its own width, or stretches", () => {
  const box = (width?: number) =>
    render(<SearchWidget engine={findEngine([], "kagi")} newTab={false} width={width} first inactive={false} />);
  expect(box(1070)).toContain("max-width:1070px");
  expect(box()).toContain("max-width:none");
  // With room at its sides, even on a page that has none.
  expect(box()).toContain("padding-left:24px");
});

it("a link's icon is the chosen one, else one that ships with the app, else the website's", () => {
  const src = (props: ComponentProps<typeof LinkIconImage>) =>
    /src="([^"]+)"/.exec(render(<LinkIconImage {...props} />))?.[1];
  const site = "http://homeassistant.local:8123/";
  const url = "https://example.com/icon.png";
  expect(src({ site, url, own: true })).toBe(url);
  expect(src({ site, url })).toBe("/site-icons/home-assistant.webp");
  expect(src({ site: "https://example.com", url })).toBe(url);
  expect(src({ site: "https://example.com" })).toBe("https://example.com/favicon.ico");
});

describe("the clock", () => {
  const text = (options: Partial<WidgetOf<"clock">>) =>
    textOf(
      render(
        <Clock
          clock={newWidget("clock", "clock", { format: "24-hour", date: false, ...options })}
          text={DEFAULT_STYLE.text}
        />,
      ),
    );

  it("shows seconds, the date and a title only when asked to", () => {
    expect(text({})).toMatch(/^\s*\d\d:\d\d\s*$/);
    expect(text({ seconds: true })).toMatch(/\d\d:\d\d:\d\d/);
    expect(text({ date: true })).toMatch(/day/);
    expect(text({ title: "Tokyo" })).toContain("Tokyo");
  });

  it("tells the time in its own time zone, and in this device's when it doesn't know the zone", () => {
    const minutes = (zone: string | null) => {
      const [hours, rest] = text({ timeZone: zone }).trim().split(":").map(Number);
      return hours * 60 + rest;
    };
    // Tokyo is always nine hours ahead of UTC. A minute may pass between the two.
    expect([540, 541]).toContain((minutes("Asia/Tokyo") - minutes("UTC") + 1440) % 1440);
    expect([0, 1]).toContain((minutes("Middle/Earth") - minutes(null) + 1440) % 1440);
  });
});

describe("the page", () => {
  const layout: WidgetLayout = {
    top: [newWidget("clock", "home"), newWidget("clock", "tokyo", { title: "Tokyo" })],
    center: [newWidget("spacer", "gap", { height: 80 }), newWidget("spacer", "rest", { fill: true })],
    left: [],
    right: [],
    bottom: [newWidget("spacer", "low", { fill: true })],
  };
  const board = (props: Partial<ComponentProps<typeof WidgetBoard>> = {}) =>
    render(
      <WidgetBoard
        layout={layout}
        spacing={{ gap: 16, sides: 24 }}
        editing={false}
        drag={{ drag: null, handleProps: () => ({ onPointerDown: () => {} }), ghost: () => {} }}
        onSelect={() => {}}
        onDelete={() => {}}
        onResize={() => {}}
        renderWidget={({ id }) => `<${id}>`}
        {...props}
      />,
    );

  it("shows only the widgets when it isn't being edited", () => {
    const html = board();
    expect(html).not.toContain("<button");
    expect(textOf(html)).not.toMatch(/px|Left|Fills/);
  });

  it("shows every area, spacer and widget when it is", () => {
    const html = board({ editing: true });
    expect(html).toContain('aria-label="Edit Clock"');
    expect(html).toContain('aria-label="Edit Clock, Tokyo"');
    const text = textOf(html);
    expect(text).toContain("80 px");
    expect(text.match(/Fills the space/g)).toHaveLength(1); // The bottom has no space left to fill.
    expect(text).toMatch(/Left.*Right/);
  });
});
