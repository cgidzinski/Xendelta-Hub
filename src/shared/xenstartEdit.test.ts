import { describe, expect, it } from "vitest";
import {
  defaultXenStartConfig,
  LINK_LIMIT,
  newWidget,
  WIDGET_LIMIT,
  WIDGET_REGIONS,
  type QuickLink,
  type Widget,
  type WidgetRegion,
  type XenStartConfig,
} from "./xenstart";
import {
  addLink,
  addWidget,
  copyWidget,
  EditError,
  editLink,
  editWidget,
  endOf,
  findWidget,
  moveLink,
  moveWidget,
  nudgedPlace,
  removeEngine,
  removeLink,
  removeWidget,
  saveEngine,
} from "./xenstartEdit";
import { applyPreset, DEFAULT_STYLE, isDefaultStyle } from "./xenstartStyle";

const page = (regions: Partial<Record<WidgetRegion, Widget[]>>): XenStartConfig => ({
  ...defaultXenStartConfig(),
  layout: { top: [], center: [], left: [], right: [], bottom: [], ...regions },
});
/** The ids in each area that has any: "top: a b | center: c". */
const ids = ({ layout }: XenStartConfig) =>
  WIDGET_REGIONS.filter((region) => layout[region].length)
    .map((region) => `${region}: ${layout[region].map(({ id }) => id).join(" ")}`)
    .join(" | ");

const link = (id: string): QuickLink => ({ id, label: id, url: `https://${id}.example.com` });
const group = (id: string, ...links: string[]) => newWidget("links", id, { items: links.map(link) });
const groups = (config: XenStartConfig) =>
  Object.fromEntries(
    config.layout.center.map((widget) => [widget.id, widget.type === "links" && widget.items.map(({ id }) => id)]),
  );

describe("widget edits", () => {
  const [clock, tokyo, search] = [newWidget("clock", "clock"), newWidget("clock", "tokyo"), newWidget("search", "s")];
  const config = page({ top: [clock], center: [search] });

  it("adds any number of one type, each once", () => {
    const two = addWidget(config, tokyo, "center", 0);
    expect(ids(two)).toBe("top: clock | center: tokyo s");
    expect(addWidget(two, tokyo, "left")).toBe(two);
    const full = page({ left: Array.from({ length: WIDGET_LIMIT }, (_, i) => newWidget("today", `t${i}`)) });
    expect(() => addWidget(full, clock, "top")).toThrow(EditError);
  });

  it("changes, moves and removes only the one that is meant", () => {
    const two = addWidget(config, tokyo, "center", 0);
    const changed = editWidget(two, tokyo, { timeZone: "Asia/Tokyo" });
    expect(findWidget(changed.layout, "tokyo")?.widget).toEqual({ ...tokyo, timeZone: "Asia/Tokyo" });
    expect(findWidget(changed.layout, "clock")?.widget).toBe(clock);
    const moved = moveWidget(changed, "tokyo", "center", 1);
    expect(ids(moved)).toBe("top: clock | center: s tokyo");
    expect(moveWidget(moved, "tokyo", "center", 1)).toEqual(moved);
    expect(ids(removeWidget(moved, "clock"))).toBe("center: s tokyo");
    expect(removeWidget(config, "tokyo")).toBe(config);
    expect(() => moveWidget(config, "tokyo", "top")).toThrow("removed in another tab");
    expect(() => editWidget(config, tokyo, { size: 32 })).toThrow("removed in another tab");
  });

  it("copies a widget with its settings, and gives its links ids of their own", () => {
    let count = 0;
    const copy = copyWidget({ ...group("g", "a", "b"), columns: 3 }, () => `new-${count++}`);
    expect(copy).toMatchObject({ id: "new-0", columns: 3, items: [{ label: "a" }, { label: "b" }] });
    expect(ids(addWidget(page({ center: [group("g", "a", "b")] }), copy, "center"))).toBe("center: g new-0");
    expect(copy.type === "links" && copy.items.map(({ id }) => id)).toEqual(["new-1", "new-2"]);
  });

  it("adds above the spacer that keeps the rest in place", () => {
    const { layout } = defaultXenStartConfig();
    expect(endOf(layout, "center")).toBe(layout.center.length - 1);
    expect(endOf(layout, "top")).toBe(0);
    expect(endOf(page({ left: [newWidget("spacer", "fixed")] }).layout, "left")).toBe(1);
  });

  it("steps through the page's order one place at a time, and back again", () => {
    const [links, today] = [newWidget("links", "l"), newWidget("today", "t")];
    let current = page({ top: [clock], center: [search, links], bottom: [today] });
    const seen = [];
    for (const step of [1, 1, 1, 1, -1, -1, -1, -1] as const) {
      const place = nudgedPlace(current.layout, "clock", step);
      if (place) current = moveWidget(current, "clock", place.region, place.index);
      seen.push(ids(current));
    }
    expect(seen).toEqual([
      "center: clock s l | bottom: t",
      "center: s clock l | bottom: t",
      "center: s l clock | bottom: t",
      "center: s l | bottom: clock t",
      "center: s l clock | bottom: t",
      "center: s clock l | bottom: t",
      "center: clock s l | bottom: t",
      "center: clock s l | bottom: t",
    ]);
  });
});

describe("quick-link edits", () => {
  const config = page({ center: [group("one", "a", "b", "c"), group("two", "d")] });

  it("adds to one group, once", () => {
    const added = addLink(config, "two", link("e"));
    expect(groups(added)).toEqual({ one: ["a", "b", "c"], two: ["d", "e"] });
    expect(addLink(added, "one", link("e"))).toBe(added);
    expect(() => addLink(config, "gone", link("e"))).toThrow("removed in another tab");
    const full = page({ center: [group("one", ...Array.from({ length: LINK_LIMIT }, (_, i) => `x${i}`))] });
    expect(() => addLink(full, "one", link("e"))).toThrow(EditError);
  });

  it("moves within a group and into another one", () => {
    expect(groups(moveLink(config, "a", "one", 1)).one).toEqual(["b", "a", "c"]);
    expect(groups(moveLink(config, "c", "one", 0)).one).toEqual(["c", "a", "b"]);
    expect(groups(moveLink(config, "b", "two"))).toEqual({ one: ["a", "c"], two: ["d", "b"] });
    expect(() => moveLink(config, "gone", "one")).toThrow(EditError);
  });

  it("doesn't lose a link whose new group is gone or full", () => {
    expect(() => moveLink(config, "a", "gone")).toThrow(EditError);
    const full = group("full", ...Array.from({ length: LINK_LIMIT }, (_, i) => `x${i}`));
    expect(() => moveLink(page({ center: [group("one", "a"), full] }), "a", "full")).toThrow(EditError);
  });

  it("removes a link and puts it back where it was", () => {
    const removed = removeLink(config, "b");
    expect(groups(removed).one).toEqual(["a", "c"]);
    expect(addLink(removed, "one", link("b"), 1)).toEqual(config);
  });

  it("keeps another tab's change to the field this one didn't touch", () => {
    const original = link("a");
    const elsewhere = page({
      center: [
        newWidget("links", "one", {
          items: [{ ...original, label: "Renamed", iconUrl: "https://a.example.com/i.png" }],
        }),
      ],
    });
    const first = ({ layout }: XenStartConfig) => layout.center[0].type === "links" && layout.center[0].items[0];
    expect(first(editLink(elsewhere, original, { label: "a", url: "https://new.example.com" }))).toMatchObject({
      label: "Renamed",
      url: "https://new.example.com",
      iconUrl: undefined,
    });
    expect(first(editLink(elsewhere, original, { label: "Mine", url: original.url }))).toMatchObject({
      label: "Mine",
      iconUrl: "https://a.example.com/i.png",
    });
    expect(() => editLink(page({}), original, original)).toThrow("removed in another tab");
  });
});

describe("search-engine edits", () => {
  const engine = { id: "docs", name: "Docs", url: "https://docs.example.com/?q=%s" };

  it("adds, replaces and removes, and only search boxes that used it go back to Google", () => {
    const added = saveEngine(page({}), engine);
    expect(saveEngine(added, { ...engine, name: "Manual" }).engines).toEqual([{ ...engine, name: "Manual" }]);
    expect(() => saveEngine(added, { ...engine, id: "other" })).toThrow(EditError);
    const boxes = [newWidget("search", "one", { engine: "docs" }), newWidget("search", "two", { engine: "kagi" })];
    const removed = removeEngine({ ...added, layout: page({ top: boxes }).layout }, "docs");
    expect(removed.engines).toEqual([]);
    expect(removed.layout.top).toMatchObject([{ engine: "google" }, { engine: "kagi" }]);
  });
});

describe("style presets", () => {
  it("change the cards and keep the person's colors, and Default clears everything", () => {
    const mine = { ...DEFAULT_STYLE, accent: "#ff8800", card: { ...DEFAULT_STYLE.card, color: "#102030" } };
    expect(applyPreset(mine, "glass")).toMatchObject({ accent: "#ff8800", card: { color: "#102030", blur: true } });
    expect(applyPreset(mine, "minimal").card).toMatchObject({ opacity: 0, border: false });
    expect(isDefaultStyle(mine)).toBe(false);
    expect(isDefaultStyle(applyPreset(mine, "default"))).toBe(true);
  });
});
