import type { ComponentProps, ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "@mui/material/styles";
import { newWidget, type WidgetLayout, type WidgetOf } from "@shared/xenstart";
import { findEngine } from "@shared/xenstartSearch";
import { DEFAULT_STYLE } from "@shared/xenstartStyle";
import { createAppTheme } from "../../../theme";
import QuickLinks from "./links/QuickLinks";
import SearchWidget from "./widgets/SearchWidget";
import Clock from "./widgets/Clock";
import WidgetBoard from "./widgets/WidgetBoard";

const render = (element: ReactElement) =>
  renderToStaticMarkup(<ThemeProvider theme={createAppTheme("light")}>{element}</ThemeProvider>);
const textOf = (html: string) => html.replace(/<style[^>]*>.*?<\/style>|<[^>]+>/g, " ");
const docs = { id: "docs", label: "Docs", url: "https://docs.example.com" };

describe("quick links", () => {
  const quickLinks = (group: Partial<WidgetOf<"links">> = {}, editing = false) =>
    render(
      <QuickLinks
        group={newWidget("links", "links", { items: [docs], ...group })}
        editing={editing}
        showBlanks={editing}
        adding={false}
        onAdd={() => {}}
        onEdit={() => {}}
        onMove={() => {}}
        onReceiver={() => {}}
      />,
    );

  it("asks for the first link instead of showing nothing", () => {
    expect(quickLinks({ items: [] })).toContain("Add your first link");
    expect(quickLinks({ items: [], columns: 4 }, true).match(/"Add link"/g)).toHaveLength(4);
  });

  it("are links until they are edited, when every blank spot can be filled", () => {
    expect(quickLinks()).toContain('href="https://docs.example.com"');
    expect(quickLinks()).not.toContain("Add link");
    const editing = quickLinks({}, true);
    expect(editing).not.toContain("<a ");
    expect(editing).toContain('aria-label="Edit Docs"');
    expect(quickLinks({ columns: 2, rows: 2 }, true).match(/"Add link"/g)).toHaveLength(3);
    expect(quickLinks({ columns: 1 }, true)).not.toContain("Add link");
  });

  it("still names a link whose title is hidden", () => {
    const html = quickLinks({ labels: false, shape: "circle" });
    expect(html).toContain('aria-label="Docs"');
    expect(html).not.toContain(">Docs<");
  });
});

it("the search box names its engine", () => {
  const html = render(<SearchWidget engine={findEngine([], "kagi")} newTab={false} first inactive={false} />);
  expect(html).toContain('placeholder="Search with Kagi"');
  expect(html).not.toContain("<button");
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
