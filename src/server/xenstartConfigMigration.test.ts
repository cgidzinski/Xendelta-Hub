import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { defaultXenStartConfig } from "@shared/xenstart";
import { createUser, startTestApp, type TestApp } from "./testing/testApp";
import * as migration from "../../migrations/1796400000000-xenstart-config-groups";

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./routes/xenstart/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const collection = () => mongoose.connection.collection("xenstarts");
const link = { id: randomUUID(), label: "Docs", url: "https://example.com", slot: 3 };
const image = { id: randomUUID(), data: Buffer.from("image") };

const full = {
  owner_id: "full",
  revision: 7,
  links: [link],
  engine: "DuckDuckGo",
  sections: ["pinned"],
  layout: { top: ["clock"], center: ["search"], left: ["links"], right: [], bottom: ["pinned"] },
  regionStyles: { top: { height: 2 } },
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

describe("XenStart config migration", () => {
  it("groups the settings, can be repeated, and answers through the API", async () => {
    const { user, token } = await createUser();
    const owned = { ...full, owner_id: String(user._id) };
    await collection().insertMany([full, oldest, withClock, owned].map((doc) => structuredClone(doc)));
    await migration.up(mongoose.connection);
    const once = await collection().find().toArray();
    await migration.up(mongoose.connection);
    expect(await collection().find().toArray()).toEqual(once);

    const byOwner = (owner_id: string) => once.find((doc) => doc.owner_id === owner_id)!;
    const migrated = byOwner("full");
    expect(migrated).toMatchObject({
      revision: 8,
      layout: full.layout,
      regionStyles: full.regionStyles,
      search: { engine: "duckduckgo", custom: [] },
      links: { items: [link], rows: 3, columns: 4, tileSize: "small" },
      clock: { format: "24-hour", size: "large", seconds: true, date: false },
      background: { url: "", fit: "contain", dim: 72 },
    });
    expect(migrated.backgroundImage.data.buffer.toString()).toBe("image");
    for (const field of ["engine", "sections", "appearance", "clockFormat", "clockSize", "linkTileSize"])
      expect(migrated).not.toHaveProperty(field);

    expect(byOwner("oldest").layout).toMatchObject({ center: ["search", "links"], bottom: ["attention", "activity"] });
    expect(byOwner("clock")).toMatchObject({
      layout: { center: ["clock", "search", "links"] },
      background: { url: "https://example.com/a.jpg" },
    });

    // What people had keeps looking the same: what the old settings couldn't say is the default.
    const { data } = (await request(t.app).get("/api/xenstart").set("Authorization", `Bearer ${token}`).expect(200))
      .body;
    const defaults = defaultXenStartConfig();
    expect(data).toEqual({
      revision: 8,
      layout: full.layout,
      regionStyles: full.regionStyles,
      search: { ...defaults.search, engine: "duckduckgo" },
      links: { items: [link], rows: 3, columns: 4, tileSize: "small" },
      clock: { ...defaults.clock, format: "24-hour", size: "large" },
      background: { ...defaults.background, fit: "contain", imageId: image.id },
      style: defaults.style,
    });
  });

  it("goes back to the old shape", async () => {
    await collection().updateOne({ owner_id: "oldest" }, { $set: { "search.engine": "kagi" } });
    await migration.down(mongoose.connection);
    await migration.down(mongoose.connection);
    const { _id, backgroundImage, ...reverted } = (await collection().findOne({ owner_id: "full" }))!;
    const { backgroundImage: _image, ...expected } = full;
    expect(reverted).toEqual({ ...expected, revision: 9 });
    expect(backgroundImage.id).toBe(image.id);
    expect(await collection().findOne({ owner_id: "oldest" })).toMatchObject({
      engine: "Google", // The old settings only know three engines.
      sections: ["attention", "activity"],
      links: [],
    });
  });
});
