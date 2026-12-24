import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import sharp from "sharp";
import { defaultXenStartConfig, QUICK_LINK_LIMIT, type QuickLink, type XenStartConfig } from "@shared/xenstart";
import { createUser, startTestApp, type TestApp } from "../testing/testApp";

const { fetchPublic } = vi.hoisted(() => ({ fetchPublic: vi.fn() }));
vi.mock("../utils/safeFetch", () => ({ fetchPublic }));

let t: TestApp;
const path = "/api/xenstart";
const usagePath = "/api/feed/usage";

beforeAll(async () => {
  t = await startTestApp([() => import("./xenstart/index.js"), () => import("./feed/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const link = (label: string, url = "https://example.com") => ({ id: randomUUID(), label, url });
const withLinks = (config: XenStartConfig, items: QuickLink[]): XenStartConfig => ({
  ...config,
  links: { ...config.links, items },
});
const get = (token: string) => request(t.app).get(path).set(auth(token));
const save = (token: string, config: XenStartConfig) => request(t.app).put(path).set(auth(token)).send(config);

const uuid = randomUUID();

describe("XenStart", () => {
  it("answers the defaults until something is saved, and keeps each person's page to themselves", async () => {
    const [user, other] = await Promise.all([createUser(), createUser()]);
    const initial = defaultXenStartConfig();
    expect((await get(user.token).expect(200)).body.data).toEqual(initial);
    const used = async () => (await request(t.app).get(usagePath).set(auth(user.token)).expect(200)).body.data.used;
    expect(await used()).not.toContain("xenstart");
    const saved = (await save(user.token, withLinks(initial, [link("A")])).expect(200)).body.data;
    expect(saved.revision).toBe(1);
    expect((await get(user.token).expect(200)).body.data).toEqual(saved);
    expect(await used()).toContain("xenstart");
    expect((await get(other.token).expect(200)).body.data).toEqual(initial);
    await save(other.token, saved).expect(409);
  });

  it("keeps every setting as it was saved", async () => {
    const { token } = await createUser();
    const engine = { id: uuid, name: "Docs", url: "https://docs.example.com/?q=%s", keyword: "d" };
    const config: XenStartConfig = {
      revision: 0,
      layout: { top: ["clock"], center: ["links"], left: ["today", "pinned"], right: ["search"], bottom: ["activity"] },
      regionStyles: {
        top: { alignment: "center", height: 2 },
        bottom: { height: null, alignment: "start", paddingTop: 48 },
        right: { paddingTop: 16 },
      },
      search: { engine: uuid, custom: [engine], switcher: false, keywords: false, newTab: true },
      links: {
        items: [
          { ...link("First"), slot: 0, iconUrl: "https://example.com/icon.png" },
          { ...link("Last"), slot: 8 },
        ],
        rows: 3,
        columns: 5,
        tileSize: "small",
      },
      clock: { format: "24-hour", size: "large", seconds: false, date: true },
      background: { url: "https://example.com/photo.jpg", imageId: null, fit: "contain", dim: 20 },
      style: {
        card: { color: "#102030", opacity: 45, blur: true, border: false, borderColor: "#ffffff", radius: "pill" },
        text: { font: "serif", scale: "xl", color: "#fafafa" },
        accent: "#ff8800",
        clock: { font: "mono", weight: 300 },
        tiles: { labels: false, shape: "circle" },
      },
    };
    const expected = { ...config, revision: 1 };
    expect((await save(token, config).expect(200)).body.data).toEqual(expected);
    expect((await get(token).expect(200)).body.data).toEqual(expected);
    // Back to the defaults, which clears what has no value again (colors, regions, lists).
    await save(token, { ...defaultXenStartConfig(), revision: 1 }).expect(200);
    expect((await get(token).expect(200)).body.data).toEqual({ ...defaultXenStartConfig(), revision: 2 });
  });

  it("fills in what a page saved before a setting existed doesn't have", async () => {
    const { token, user } = await createUser();
    await save(token, defaultXenStartConfig()).expect(200);
    await mongoose.connection
      .collection("xenstarts")
      .updateOne({ owner_id: String(user._id) }, { $unset: { style: "", clock: "", "search.keywords": "" } });
    expect((await get(token).expect(200)).body.data).toEqual({ ...defaultXenStartConfig(), revision: 1 });
  });

  it("requires authentication and refuses invalid settings", async () => {
    const initial = defaultXenStartConfig();
    const { token } = await createUser();
    await request(t.app).get(path).expect(401);
    await request(t.app).put(path).send(initial).expect(401);
    const a = link("A");
    const engine = { id: uuid, name: "Docs", url: "https://docs.example.com/?q=%s", keyword: "d" };
    const engines = (...custom: object[]) => ({ ...initial, search: { ...initial.search, custom } });
    const other = { ...engine, id: randomUUID(), name: "Other", keyword: "o" };
    const { card, text } = initial.style;
    const invalid = {
      "a script link": withLinks(initial, [link("A", "javascript:alert(1)")]),
      "a link without a protocol": withLinks(initial, [link("A", "example.com")]),
      "a link with credentials": withLinks(initial, [link("A", "https://user:password@example.com")]),
      "a blank title": withLinks(initial, [link(" ")]),
      "a repeated link": withLinks(initial, [a, a]),
      "a shared slot": withLinks(initial, [
        { ...a, slot: 0 },
        { ...link("B"), slot: 0 },
      ]),
      "a slot off the grid": withLinks(initial, [{ ...a, slot: QUICK_LINK_LIMIT }]),
      "too many links": withLinks(
        initial,
        Array.from({ length: QUICK_LINK_LIMIT + 1 }, () => link("A")),
      ),
      "too many columns": { ...initial, links: { ...initial.links, columns: 7 } },
      "no rows": { ...initial, links: { ...initial.links, rows: 0 } },
      "an unknown engine": { ...initial, search: { ...initial.search, engine: "altavista" } },
      "a removed engine": { ...initial, search: { ...initial.search, engine: uuid } },
      "an engine without %s": engines({ ...engine, url: "https://docs.example.com/" }),
      "an engine with two %s": engines({ ...engine, url: "https://docs.example.com/%s?q=%s" }),
      "an engine with %s as its host": engines({ ...engine, url: "https://%s/" }),
      "a script engine": engines({ ...engine, url: "javascript:alert('%s')" }),
      "an engine with credentials": engines({ ...engine, url: "https://a:b@docs.example.com/?q=%s" }),
      "a repeated engine name": engines(engine, { ...other, name: "DOCS" }),
      "a repeated keyword": engines(engine, { ...other, keyword: "D" }),
      "a keyword with a space": engines({ ...engine, keyword: "d d" }),
      "an unknown time format": { ...initial, clock: { ...initial.clock, format: "other" } },
      "a widget placed twice": { ...initial, layout: { ...initial.layout, bottom: ["search"] } },
      "an unknown widget": { ...initial, layout: { ...initial.layout, bottom: ["weather"] } },
      "a height at the side": { ...initial, regionStyles: { right: { height: 2 } } },
      "an odd padding": { ...initial, regionStyles: { bottom: { paddingTop: 7 } } },
      "an unknown height": { ...initial, regionStyles: { top: { height: 5 } } },
      "a plain HTTP background": { ...initial, background: { ...initial.background, url: "http://example.com/a.jpg" } },
      "an unknown fit": { ...initial, background: { ...initial.background, fit: "invalid" } },
      "too much dimming": { ...initial, background: { ...initial.background, dim: 100 } },
      "a color that is CSS": { ...initial, style: { ...initial.style, accent: "red; background: url(x)" } },
      "an odd opacity": { ...initial, style: { ...initial.style, card: { ...card, opacity: 42 } } },
      "an unknown font": { ...initial, style: { ...initial.style, text: { ...text, font: "Comic Sans" } } },
      "settings from before they were grouped": { revision: 0, links: [], engine: "Google", sections: [] },
    };
    for (const [name, config] of Object.entries(invalid)) {
      const { status } = await request(t.app).put(path).set(auth(token)).send(config);
      expect(status, name).toBe(400);
    }
    expect((await get(token).expect(200)).body.data).toEqual(initial);
  });

  it("saves any number of search engines", async () => {
    const { token } = await createUser();
    const initial = defaultXenStartConfig();
    const custom = Array.from({ length: 60 }, (_, i) => ({
      id: randomUUID(),
      name: `Engine ${i}`,
      url: `https://example.com/${i}?q=%s`,
    }));
    await save(token, { ...initial, search: { ...initial.search, custom } }).expect(200);
    expect((await get(token).expect(200)).body.data.search.custom).toEqual(custom);
  });

  it("allows only one write per revision, including concurrent first saves", async () => {
    const { token } = await createUser();
    const { search, ...first } = defaultXenStartConfig();
    for (const revision of [0, 1]) {
      const results = await Promise.all(
        ["bing", "duckduckgo"].map((engine) => save(token, { ...first, revision, search: { ...search, engine } })),
      );
      expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
      const winner = results.find((response) => response.status === 200);
      expect((await get(token).expect(200)).body.data).toEqual(winner?.body.data);
    }
  });

  it("suggests a title and the page’s favicon, with a fallback when a site is unavailable", async () => {
    const { token } = await createUser();
    const bookmarkPath = `${path}/bookmark`;
    const lookup = (url: string) => request(t.app).post(bookmarkPath).set(auth(token)).send({ url });
    await request(t.app).post(bookmarkPath).send({ url: "https://example.com" }).expect(401);
    await lookup("javascript:alert(1)").expect(400);
    fetchPublic.mockResolvedValueOnce({
      url: "https://example.com/articles/one",
      body: Buffer.from('<title>News &amp; Notes</title><link rel="shortcut icon" href="../icons/site.png">'),
    });
    expect((await lookup("https://www.example.com").expect(200)).body.data).toEqual({
      label: "News & Notes",
      iconUrl: "https://example.com/icons/site.png",
    });
    fetchPublic.mockRejectedValueOnce(new Error("Page unavailable"));
    expect((await lookup("https://www.example.com").expect(200)).body.data).toEqual({ label: "example.com" });
  });

  it("stores one private background, keeps it through other edits, and clears it on replacement or removal", async () => {
    const [owner, other] = await Promise.all([createUser(), createUser()]);
    const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    const upload = (config: XenStartConfig, bytes = png) =>
      request(t.app)
        .put(path)
        .set(auth(owner.token))
        .field("config", JSON.stringify(config))
        .attach("background", bytes, "background.png");
    const initial = defaultXenStartConfig();
    await upload(initial, Buffer.from("not an image")).expect(400);
    expect((await get(owner.token).expect(200)).body.data).toEqual(initial);

    const uploaded = (await upload(initial).expect(200)).body.data;
    const imagePath = `${path}/background/${uploaded.background.imageId}`;
    expect(uploaded).not.toHaveProperty("backgroundImage");
    expect((await get(owner.token).expect(200)).body.data).toEqual(uploaded);
    const image = await request(t.app)
      .get(imagePath)
      .set(auth(owner.token))
      .expect("Content-Type", "image/webp")
      .expect("Cache-Control", /immutable/)
      .expect(200);
    expect(await sharp(image.body).metadata()).toMatchObject({ format: "webp", width: 20, height: 10 });
    await request(t.app).get(imagePath).expect(401);
    await request(t.app).get(imagePath).set(auth(other.token)).expect(404);
    expect((await request(t.app).get(usagePath).set(auth(owner.token)).expect(200)).body.data.used).toContain(
      "xenstart",
    );

    const retained = (await save(owner.token, withLinks(uploaded, [link("A")])).expect(200)).body.data;
    expect(retained.background.imageId).toBe(uploaded.background.imageId);
    await upload(uploaded).expect(409);
    const replaced = (await upload(retained).expect(200)).body.data;
    expect(replaced.background.imageId).not.toBe(uploaded.background.imageId);
    await request(t.app).get(imagePath).set(auth(owner.token)).expect(404);

    const background = { ...replaced.background, imageId: null };
    const removed = (await save(owner.token, { ...replaced, background }).expect(200)).body.data;
    expect(removed.background.imageId).toBeNull();
    await request(t.app).get(`${path}/background/${replaced.background.imageId}`).set(auth(owner.token)).expect(404);
    const restored = (await upload(removed).expect(200)).body.data;
    const url = "https://example.com/wallpaper.jpg";
    const remote = (await save(owner.token, { ...restored, background: { ...restored.background, url } }).expect(200))
      .body.data;
    expect(remote.background).toMatchObject({ url, imageId: null });
  });
});
