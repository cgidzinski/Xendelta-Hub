import { describe, expect, it } from "vitest";
import { defaultXenStartConfig, fillsArea, isTimeZone, newWidget } from "./xenstart";

describe("widgets", () => {
  it("each start with settings of their own", () => {
    const [one, two] = [newWidget("links", "one"), newWidget("links", "two", { columns: 3 })];
    one.items.push({ id: "a", label: "A", url: "https://example.com" });
    expect(two).toMatchObject({ id: "two", type: "links", items: [], columns: 3 });
  });

  it("only fill an area that is taller than what is in it", () => {
    const spacer = newWidget("spacer", "s", { fill: true });
    expect(fillsArea(spacer, "center")).toBe(true);
    expect(fillsArea(spacer, "top")).toBe(false);
    expect(fillsArea(newWidget("spacer", "s"), "left")).toBe(false);
  });
});

it("the page starts the same wherever it is opened first", () => {
  expect(defaultXenStartConfig()).toEqual(defaultXenStartConfig());
});

it("knows a time zone from any other text", () => {
  expect(isTimeZone("Asia/Tokyo")).toBe(true);
  expect(isTimeZone("Middle/Earth")).toBe(false);
});
