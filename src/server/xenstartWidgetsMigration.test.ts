import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { defaultXenStartConfig, newWidget, type XenStartConfig } from "@shared/xenstart";
import { createUser, startTestApp, type TestApp } from "./testing/testApp";
import * as migration from "../../migrations/1796400000000-xenstart-widgets";

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./routes/xenstart/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const collection = () => mongoose.connection.collection("xenstarts");
const link = (label: string, slot?: number) => ({
  id: randomUUID(),
  label,
  url: "https://example.com",
  ...(slot !== undefined && { slot }),
});
const image = { id: randomUUID(), data: Buffer.from("image") };
// A gap, one without a spot, and one past the end of a grid of 3 by 4.
const links = [link("Fourth", 3), link("First", 0), link("Second"), link("Hidden", 20)];

const full = {
  owner_id: "full",
  revision: 7,
  links,
  engine: "DuckDuckGo",
  sections: ["pinned"],
  layout: { top: ["clock"], center: ["search"], left: ["links"], right: [], bottom: ["pinned"] },
  regionStyles: { top: { height: 2 }, left: { alignment: "center", paddingTop: 48 } },
  appearance: { rows: 3, columns: 4, backgroundUrl: "", showClock: true },
  clockFormat: "24-hour",
  clockSize: "large",
  linkTileSize: "small",
  backgroundFit: "contain",
  backgroundImage: image,
};
/** From before widgets had a layout, or sizes, or an appearance. */
const oldest = { owner_id: "oldest", revision: 1, links: [], engine: "Google", sections: ["activity", "attention"] };
const withClock = {
  ...oldest,
  owner_id: "clock",
  appearance: { rows: 2, columns: 6, backgroundUrl: "https://example.com/a.jpg", showClock: true },
};
const noLinksWidget = {
  ...oldest,
  owner_id: "no links widget",
  links: [link("Kept", 0)],
  layout: { top: [], center: ["search"], left: [], right: [], bottom: [] },
};

const types = (layout: XenStartConfig["layout"]) =>
  Object.fromEntries(
    Object.entries(layout).map(([region, widgets]) => [
      region,
      widgets.map((w) => (w.type !== "spacer" ? w.type : w.fill ? "fill" : w.height)),
    ]),
  );

describe("XenStart widgets migration", () => {
  it("gives every widget its settings, can be repeated, and answers through the API", async () => {
    const { user, token } = await createUser();
    const owned = { ...full, owner_id: String(user._id) };
    await collection().insertMany(
      [full, oldest, withClock, noLinksWidget, owned].map((doc) => structuredClone(doc)) as object[],
    );
    await migration.up(mongoose.connection);
    const once = await collection().find().toArray();
    await migration.up(mongoose.connection);
    expect(await collection().find().toArray()).toEqual(once);

    const byOwner = (owner_id: string) => once.find((doc) => doc.owner_id === owner_id)!;
    const migrated = byOwner("full");
    expect(migrated).toMatchObject({ revision: 8, engines: [], background: { url: "", fit: "contain", dim: 72 } });
    expect(migrated.backgroundImage.data.buffer.toString()).toBe("image");
    for (const field of Object.keys(full).filter((key) => !(key in defaultXenStartConfig()) && key !== "owner_id"))
      if (field !== "backgroundImage") expect(migrated).not.toHaveProperty(field);

    // Alignment and the space above become spacers, and the middle of the page stays the middle.
    expect(types(migrated.layout)).toEqual({
      top: ["clock"],
      center: ["fill", "search", "fill"],
      left: ["fill", 48, "links", "fill"],
      right: [],
      bottom: ["pinned"],
    });
    expect(types(byOwner("oldest").layout)).toMatchObject({
      center: ["fill", "search", "links", "fill"],
      bottom: ["attention", "activity"],
    });
    expect(types(byOwner("clock").layout).center).toEqual(["fill", "clock", "search", "links", "fill"]);
    expect(byOwner("clock").background.url).toBe("https://example.com/a.jpg");
    // Nobody loses links because their widget was off the page.
    expect(byOwner("no links widget").layout.center[2]).toMatchObject({ type: "links", items: [{ label: "Kept" }] });

    const { data } = (await request(t.app).get("/api/xenstart").set("Authorization", `Bearer ${token}`).expect(200))
      .body as { data: XenStartConfig };
    const defaults = defaultXenStartConfig();
    expect(data).toMatchObject({ revision: 8, spacing: defaults.spacing, style: defaults.style, engines: [] });
    expect(data.background).toEqual({ ...defaults.background, fit: "contain" });
    // What people had keeps looking the same: the old clock had seconds and no date.
    expect(data.layout.top).toEqual([
      newWidget("clock", "clock", { format: "24-hour", size: 88, seconds: true, date: false }),
    ]);
    expect(data.layout.center[1]).toEqual(newWidget("search", "search", { engine: "duckduckgo" }));
    // Everyone stays in their spot; the others take the free ones.
    const inSpots = [links[1], links[2], links[3], links[0]].map((item, slot) => ({ ...item, slot }));
    expect(data.layout.left[2]).toEqual(
      newWidget("links", "links", { items: inSpots, columns: 4, rows: 3, tileSize: "small" }),
    );
    // And it can be saved again as it is.
    await request(t.app).put("/api/xenstart").set("Authorization", `Bearer ${token}`).send(data).expect(200);
  });

  it("converts a page an earlier version of this change had already grouped", async () => {
    const { user, token } = await createUser();
    const custom = { id: randomUUID(), name: "Docs", url: "https://docs.example.com/?q=%s" };
    const style = { ...defaultXenStartConfig().style, accent: "#ff8800" };
    await collection().insertOne({
      owner_id: String(user._id),
      revision: 8,
      layout: { top: ["clock"], center: ["search"], left: ["links"], right: [], bottom: ["pinned"] },
      regionStyles: {},
      search: {
        engine: custom.id,
        custom: [{ ...custom, keyword: "d" }],
        switcher: true,
        keywords: true,
        newTab: true,
      },
      links: { items: structuredClone(links), rows: 3, columns: 4, tileSize: "small" },
      clock: { format: "24-hour", size: "large", seconds: false, date: true },
      background: { url: "https://example.com/a.jpg", fit: "contain", dim: 30 },
      style: { ...style, clock: { font: "mono", weight: 700 }, tiles: { labels: false, shape: "circle" } },
    });
    await migration.up(mongoose.connection);
    const saved = (await collection().findOne({ owner_id: String(user._id) }))!;
    for (const field of ["search", "links", "clock", "regionStyles"]) expect(saved).not.toHaveProperty(field);

    expect(Object.keys(saved.style).sort()).toEqual(["accent", "card", "text"]);

    const page = request(t.app).get("/api/xenstart").set("Authorization", `Bearer ${token}`);
    const { data } = (await page.expect(200)).body as { data: XenStartConfig };
    expect(data).toMatchObject({
      revision: 9,
      engines: [custom],
      background: { url: "https://example.com/a.jpg", fit: "contain", dim: 30 },
      style,
    });
    expect(data.layout.top).toEqual([
      newWidget("clock", "clock", {
        format: "24-hour",
        size: 88,
        seconds: false,
        date: true,
        font: "mono",
        weight: 700,
      }),
    ]);
    expect(data.layout.center[1]).toEqual(newWidget("search", "search", { engine: custom.id, newTab: true }));
    expect(data.layout.left[0]).toMatchObject({
      type: "links",
      rows: 3,
      labels: false,
      shape: "circle",
      columns: 4,
      tileSize: "small",
    });
    expect(data.layout.left[0]).toHaveProperty("items.length", 4);
    await request(t.app).put("/api/xenstart").set("Authorization", `Bearer ${token}`).send(data).expect(200);
    await collection().deleteOne({ _id: saved._id });
  });

  it("goes back to the old shape", async () => {
    await collection().updateOne(
      { owner_id: "oldest" },
      { $set: { "layout.center.1.engine": "kagi" }, $push: { "layout.top": newWidget("clock", "second") } as object },
    );
    await migration.down(mongoose.connection);
    await migration.down(mongoose.connection);
    const { _id, backgroundImage, ...reverted } = (await collection().findOne({ owner_id: "full" }))!;
    const { backgroundImage: _image, ...expected } = full;
    expect(reverted).toEqual({
      ...expected,
      revision: 9,
      regionStyles: {},
      links: [links[1], links[2], links[3], links[0]].map((item, slot) => ({ ...item, slot })),
    });
    expect(backgroundImage.id).toBe(image.id);
    expect(await collection().findOne({ owner_id: "oldest" })).toMatchObject({
      engine: "Google", // The old settings only know three engines.
      sections: ["attention", "activity"],
      layout: { top: ["clock"], center: ["search", "links"] },
      links: [],
    });
  });
});
