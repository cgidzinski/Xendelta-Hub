import { describe, expect, it } from "vitest";
import { defaultXenStartConfig, emptySlots, fillsArea, isTimeZone, linkRows, newWidget, placeLinks } from "./xenstart";

describe("widgets", () => {
  it("each start with settings of their own", () => {
    const [one, two] = [newWidget("links", "one"), newWidget("links", "two", { columns: 3 })];
    one.items.push({ id: "a", label: "A", url: "https://example.com", slot: 0 });
    expect(two).toMatchObject({ id: "two", type: "links", items: [], columns: 3 });
  });

  it("only fill an area that is taller than what is in it", () => {
    const spacer = newWidget("spacer", "s", { fill: true });
    expect(fillsArea(spacer, "center")).toBe(true);
    expect(fillsArea(spacer, "top")).toBe(false);
    expect(fillsArea(newWidget("spacer", "s"), "left")).toBe(false);
  });
});

it("puts every link in a box of its own", () => {
  const items = placeLinks([{ slot: 5 }, {}, { slot: 0 }, { slot: 5 }]);
  expect(items.map(({ slot }) => slot)).toEqual([5, 1, 0, 2]);
  const group = { items: items as never, columns: 4, rows: 1 };
  expect(linkRows(group)).toBe(2);
  expect(emptySlots(group)).toEqual([3, 4, 6, 7]);
});

it("the page starts the same wherever it is opened first", () => {
  expect(defaultXenStartConfig()).toEqual(defaultXenStartConfig());
});

it("knows a time zone from any other text", () => {
  expect(isTimeZone("Asia/Tokyo")).toBe(true);
  expect(isTimeZone("Middle/Earth")).toBe(false);
});
