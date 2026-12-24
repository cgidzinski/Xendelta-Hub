import { describe, expect, it } from "vitest";
import { defaultXenStartConfig, type QuickLink, type WidgetLayout, type XenStartConfig } from "./xenstart";
import {
  addLink,
  EditError,
  editLink,
  moveLink,
  nudgedPlace,
  placeWidget,
  removeEngine,
  removeLink,
  removeWidget,
  restoreLink,
  saveEngine,
} from "./xenstartEdit";
import { applyPreset, DEFAULT_STYLE, isDefaultStyle } from "./xenstartStyle";

const link = (id: string, slot?: number): QuickLink => ({ id, label: id, url: `https://${id}.example.com`, slot });
const withLinks = (...items: QuickLink[]): XenStartConfig => {
  const config = defaultXenStartConfig();
  return { ...config, links: { ...config.links, items } };
};
const slots = ({ links }: XenStartConfig) => links.items.map(({ id, slot }) => [id, slot]);

describe("quick-link edits", () => {
  it("adds to a free spot on the grid, once", () => {
    const added = addLink(withLinks(link("a", 0)), link("b"), 4);
    expect(slots(added)).toEqual([
      ["a", 0],
      ["b", 4],
    ]);
    expect(addLink(added, link("b"), 4)).toBe(added);
    expect(() => addLink(added, link("c"), 4)).toThrow(EditError);
    expect(() => addLink(added, link("c"), 12)).toThrow(EditError);
  });

  it("keeps another tab's change to the field this one didn't touch", () => {
    const original = link("a", 0);
    const renamedElsewhere = withLinks({ ...original, label: "Renamed", iconUrl: "https://a.example.com/i.png" });
    const moved = editLink(renamedElsewhere, original, { label: "a", url: "https://new.example.com" });
    expect(moved.links.items[0]).toMatchObject({
      label: "Renamed",
      url: "https://new.example.com",
      iconUrl: undefined,
    });
    const renamed = editLink(renamedElsewhere, original, { label: "Mine", url: original.url });
    expect(renamed.links.items[0]).toMatchObject({ label: "Mine", iconUrl: "https://a.example.com/i.png" });
    expect(() => editLink(withLinks(), original, original)).toThrow("removed in another tab");
  });

  it("removes a link without moving the rest, and puts it back", () => {
    const removed = removeLink(withLinks(link("a"), link("b"), link("c")), "b");
    expect(slots(removed)).toEqual([
      ["a", 0],
      ["c", 2],
    ]);
    const restored = restoreLink(removed, link("b", 1));
    expect(slots(restored)).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 2],
    ]);
    expect(restoreLink(restored, link("b", 1))).toBe(restored);
    expect(slots(restoreLink(addLink(removed, link("d"), 1), link("b", 1)))).toContainEqual(["b", 3]);
  });

  it("only moves a link that is there to a spot that is there", () => {
    expect(slots(moveLink(withLinks(link("a", 0)), "a", 5))).toEqual([["a", 5]]);
    expect(() => moveLink(withLinks(link("a", 0)), "a", 12)).toThrow(EditError);
    expect(() => moveLink(withLinks(), "a", 1)).toThrow(EditError);
  });
});

describe("widget edits", () => {
  const layout: WidgetLayout = { top: ["clock"], center: ["search", "links"], left: [], right: [], bottom: ["today"] };
  const config = { ...defaultXenStartConfig(), layout };

  it("places a widget anywhere, whether or not it was on the page", () => {
    expect(placeWidget(config, "activity", "left").layout.left).toEqual(["activity"]);
    const moved = placeWidget(config, "clock", "center", 1);
    expect(moved.layout).toMatchObject({ top: [], center: ["search", "clock", "links"] });
    expect(placeWidget(moved, "clock", "center", 1).layout).toEqual(moved.layout);
    expect(removeWidget(moved, "clock").layout.center).toEqual(["search", "links"]);
    expect(removeWidget(config, "activity")).toBe(config);
  });

  it("steps through the page's order one place at a time, and back again", () => {
    let current = config;
    const seen = [];
    for (const step of [1, 1, 1, 1, -1, -1, -1, -1] as const) {
      const place = nudgedPlace(current.layout, "clock", step);
      if (place) current = placeWidget(current, "clock", place.region, place.index);
      const { top, center, bottom } = current.layout;
      seen.push([top, center, bottom].map((widgets) => widgets.join()).join(" | "));
    }
    expect(seen).toEqual([
      " | clock,search,links | today",
      " | search,clock,links | today",
      " | search,links,clock | today",
      " | search,links | clock,today",
      " | search,links,clock | today",
      " | search,clock,links | today",
      " | clock,search,links | today",
      " | clock,search,links | today",
    ]);
  });
});

describe("search-engine edits", () => {
  const engine = { id: "docs", name: "Docs", url: "https://docs.example.com/?q=%s" };

  it("adds, replaces and removes, falling back when the default goes", () => {
    const added = saveEngine(defaultXenStartConfig(), engine);
    const edited = saveEngine(added, { ...engine, name: "Manual" });
    expect(edited.search.custom).toEqual([{ ...engine, name: "Manual" }]);
    expect(() => saveEngine(added, { ...engine, id: "other" })).toThrow(EditError);
    const chosen = { ...added, search: { ...added.search, engine: "docs" } };
    expect(removeEngine(chosen, "docs").search).toMatchObject({ custom: [], engine: "google" });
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
