import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import sharp from "sharp";
import {
  defaultXenStartConfig,
  LINK_LIMIT,
  newWidget,
  WIDGET_LIMIT,
  type QuickLink,
  type Widget,
  type WidgetRegion,
  type XenStartConfig,
} from "@shared/xenstart";
import { billingMonth } from "@shared/billing";
import { FileRecord } from "../models/fileRecord";
import { UsageRecord } from "../models/usageRecord";
import { removeAccountFiles } from "../utils/accountFiles";
import { bucketView } from "../testing/storage";
import { createUser, startTestApp, type TestApp } from "../testing/testApp";

const { fetchPublic } = vi.hoisted(() => ({ fetchPublic: vi.fn() }));
vi.mock("../utils/safeFetch", () => ({ fetchPublic }));

let t: TestApp;
const path = "/api/xenstart";
const usagePath = "/api/feed/usage";

beforeAll(async () => {
  t = await startTestApp([
    () => import("./xenstart/index.js"),
    () => import("./feed/index.js"),
    () => import("./storage.js"),
  ]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const link = (label: string, slot = 0, url = "https://example.com") => ({ id: randomUUID(), label, url, slot });
const place = (config: XenStartConfig, regions: Partial<Record<WidgetRegion, Widget[]>>): XenStartConfig => ({
  ...config,
  layout: { ...config.layout, ...regions },
});
const withLinks = (config: XenStartConfig, items: QuickLink[]) =>
  place(config, { center: [newWidget("links", "links", { items })] });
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
    const engine = { id: uuid, name: "Docs", url: "https://docs.example.com/?q=%s" };
    const config: XenStartConfig = {
      revision: 0,
      layout: {
        // Two of a type, each with its own settings.
        top: [
          newWidget("clock", randomUUID()),
          newWidget("clock", randomUUID(), {
            title: "Tokyo",
            timeZone: "Asia/Tokyo",
            format: "24-hour",
            seconds: true,
            date: false,
            size: 120,
            font: "mono",
            weight: 300,
          }),
        ],
        center: [
          newWidget("spacer", randomUUID(), { height: 33, unit: "%" }),
          newWidget("links", randomUUID(), {
            title: "Work",
            items: [
              { ...link("First"), iconUrl: "https://example.com/icon.png", ownIcon: true },
              { ...link("Last", 5), iconUrl: "/site-icons/unraid.webp", ownIcon: true },
            ],
            columns: 3,
            rows: 2,
            tileSize: "large",
            labels: false,
            shape: "circle",
          }),
          newWidget("links", randomUUID()),
        ],
        left: [newWidget("today", randomUUID(), { title: "Chores" }), newWidget("pinned", randomUUID())],
        right: [
          newWidget("search", randomUUID(), { engine: uuid, newTab: true, wide: true }),
          newWidget("search", randomUUID(), { engine: "kagi", width: 1070 }),
          newWidget("spacer", randomUUID(), { fill: true }),
        ],
        bottom: [newWidget("activity", randomUUID())],
      },
      engines: [engine],
      spacing: { gap: 0, sides: 120 },
      background: { url: "https://example.com/photo.jpg", imageId: null, fit: "contain", dim: 20 },
      style: {
        card: { color: "#102030", opacity: 45, blur: true, border: false, borderColor: "#ffffff", radius: "pill" },
        text: { font: "serif", scale: "xl", color: "#fafafa" },
        accent: "#ff8800",
      },
    };
    const expected = { ...config, revision: 1 };
    expect((await save(token, config).expect(200)).body.data).toEqual(expected);
    expect((await get(token).expect(200)).body.data).toEqual(expected);
    // Back to the defaults, which clears what has no value again (colors, time zones, lists).
    await save(token, { ...defaultXenStartConfig(), revision: 1 }).expect(200);
    expect((await get(token).expect(200)).body.data).toEqual({ ...defaultXenStartConfig(), revision: 2 });
  });

  it("fills in what a page saved before a setting existed doesn't have", async () => {
    const { token, user } = await createUser();
    const page = place(defaultXenStartConfig(), { top: [newWidget("clock", "clock")] });
    await save(token, page).expect(200);
    await mongoose.connection
      .collection("xenstarts")
      .updateOne(
        { owner_id: String(user._id) },
        { $unset: { style: "", "spacing.gap": "", "layout.top.0.weight": "" } },
      );
    expect((await get(token).expect(200)).body.data).toEqual({ ...page, revision: 1 });
  });

  it("leaves out settings that no longer exist, so the page can still be saved", async () => {
    const { token, user } = await createUser();
    await save(token, defaultXenStartConfig()).expect(200);
    await mongoose.connection
      .collection("xenstarts")
      .updateOne(
        { owner_id: String(user._id) },
        { $set: { "style.clock": {}, "style.tiles": {}, "layout.center.2.spots": 6 } },
      );
    const { data } = (await get(token).expect(200)).body;
    expect(data).toEqual({ ...defaultXenStartConfig(), revision: 1 });
    await save(token, data).expect(200);
  });

  it("finds a box for links that were saved without one", async () => {
    const { token, user } = await createUser();
    await save(token, withLinks(defaultXenStartConfig(), [link("A", 4), link("B", 5)])).expect(200);
    await mongoose.connection
      .collection("xenstarts")
      .updateOne({ owner_id: String(user._id) }, { $unset: { "layout.center.0.items.$[].slot": "" } });
    const { data } = (await get(token).expect(200)).body;
    expect(data.layout.center[0].items).toMatchObject([{ slot: 0 }, { slot: 1 }]);
    await save(token, data).expect(200);
  });

  it("requires authentication and refuses invalid settings", async () => {
    const initial = defaultXenStartConfig();
    const { token } = await createUser();
    await request(t.app).get(path).expect(401);
    await request(t.app).put(path).send(initial).expect(401);
    const a = link("A");
    const engine = { id: uuid, name: "Docs", url: "https://docs.example.com/?q=%s" };
    const engines = (...custom: object[]) => ({ ...initial, engines: custom });
    const other = { ...engine, id: randomUUID(), name: "Other" };
    const { card, text } = initial.style;
    /** The page with this one widget, whose settings may be anything. */
    const only = (widget: object) => place(initial, { center: [widget as Widget] });
    const links = newWidget("links", "links");
    const clock = newWidget("clock", "clock");
    const spacer = newWidget("spacer", "spacer");
    const invalid = {
      "a script link": withLinks(initial, [link("A", 0, "javascript:alert(1)")]),
      "an icon elsewhere on this site": withLinks(initial, [{ ...link("A"), iconUrl: "/site-icons/../api/x.webp" }]),
      "a link without a protocol": withLinks(initial, [link("A", 0, "example.com")]),
      "a link with credentials": withLinks(initial, [link("A", 0, "https://user:password@example.com")]),
      "two links in one box": withLinks(initial, [link("A", 3), link("B", 3)]),
      "a blank title": withLinks(initial, [link(" ")]),
      "a repeated link": withLinks(initial, [a, a]),
      "a link in two groups": place(initial, {
        center: [
          { ...links, items: [a] },
          { ...links, id: "two", items: [a] },
        ],
      }),
      "too many links": withLinks(
        initial,
        Array.from({ length: LINK_LIMIT + 1 }, (_, i) => link("A", i)),
      ),
      "too many columns": only({ ...links, columns: 9 }),
      "no rows": only({ ...links, rows: 0 }),
      "no columns": only({ ...links, columns: 0 }),
      "a search box wider than any page": only(newWidget("search", "search", { width: 1610 })),
      "an unknown engine": only(newWidget("search", "search", { engine: "altavista" })),
      "a removed engine": only(newWidget("search", "search", { engine: uuid })),
      "an engine without %s": engines({ ...engine, url: "https://docs.example.com/" }),
      "an engine with two %s": engines({ ...engine, url: "https://docs.example.com/%s?q=%s" }),
      "an engine with %s as its host": engines({ ...engine, url: "https://%s/" }),
      "a script engine": engines({ ...engine, url: "javascript:alert('%s')" }),
      "an engine with credentials": engines({ ...engine, url: "https://a:b@docs.example.com/?q=%s" }),
      "a repeated engine name": engines(engine, { ...other, name: "DOCS" }),
      "an unknown time format": only({ ...clock, format: "other" }),
      "an unknown time zone": only({ ...clock, timeZone: "Middle/Earth" }),
      "a huge clock": only({ ...clock, size: 1000 }),
      "a long title": only({ ...clock, title: "x".repeat(41) }),
      "another type's setting": only({ ...clock, columns: 3 }),
      "a widget without its settings": only({ id: "clock", type: "clock" }),
      "two widgets with one id": place(initial, { top: [clock], bottom: [clock] }),
      "too many widgets": place(initial, {
        left: Array.from({ length: WIDGET_LIMIT }, () => newWidget("today", randomUUID())),
      }),
      "an unknown widget": only({ id: "weather", type: "weather" }),
      "half a pixel": only({ ...spacer, height: 7.5 }),
      "a spacer taller than the window": only({ ...spacer, height: 101, unit: "%" }),
      "a huge gap": { ...initial, spacing: { ...initial.spacing, gap: 400 } },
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
    await save(token, { ...initial, engines: custom }).expect(200);
    expect((await get(token).expect(200)).body.data.engines).toEqual(custom);
  });

  it("allows only one write per revision, including concurrent first saves", async () => {
    const { token } = await createUser();
    for (const revision of [0, 1]) {
      const results = await Promise.all(
        ["bing", "duckduckgo"].map((engine) =>
          save(token, {
            ...place(defaultXenStartConfig(), { center: [newWidget("search", "search", { engine })] }),
            revision,
          }),
        ),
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
    expect((await lookup("https://www.example.com").expect(200)).body.data).toEqual({ label: "Example" });
  });

  it("finds the title behind a lot of script, in the page's own encoding, and the best icon that works", async () => {
    const { token } = await createUser();
    const head =
      `<script>${"x".repeat(600_000)}<title>Not this</title></script><title>Caf\xe9</title>` +
      '<link rel="icon" sizes="16x16" href="/16.png"><link rel="icon" type="image/svg+xml" href="/icon.svg">' +
      '<link rel="icon" sizes="512x512" href="/512.png"><link rel="apple-touch-icon" href="/touch.png?a=1&amp;b=2">';
    const lookup = async (works: (url: string) => boolean) => {
      fetchPublic.mockImplementation(async (url: string, { kind }: { kind: string }) => {
        if (kind === "html")
          return { url, contentType: "text/html; charset=iso-8859-1", body: Buffer.from(head, "latin1") };
        if (!works(url)) throw new Error("Not there");
      });
      const sent = request(t.app).post(`${path}/bookmark`).set(auth(token)).send({ url: "https://example.com" });
      return (await sent.expect(200)).body.data;
    };
    expect(await lookup(() => true)).toEqual({ label: "Café", iconUrl: "https://example.com/touch.png?a=1&b=2" });
    expect((await lookup((url) => /512|favicon/.test(url))).iconUrl).toBe("https://example.com/512.png");
    expect((await lookup((url) => url.endsWith("favicon.ico"))).iconUrl).toBe("https://example.com/favicon.ico");
    fetchPublic.mockReset();
  });

  it("stores one private background on the person's bill, and removes it once replaced or removed", async () => {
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
    /** What the person's bill counts, each with its file in the bucket. */
    const stored = async () => {
      const files = await FileRecord.find({ "payer.id": String(owner.user._id) }).lean();
      expect(files.every(({ key }) => bucketView("private").has(key))).toBe(true);
      return files.map(({ _id }) => String(_id));
    };
    const initial = defaultXenStartConfig();
    await upload(initial, Buffer.from("not an image")).expect(400);
    expect((await get(owner.token).expect(200)).body.data).toEqual(initial);

    const uploaded = (await upload(initial).expect(200)).body.data;
    const imagePath = `${path}/background/${uploaded.background.imageId}`;
    expect(uploaded).not.toHaveProperty("backgroundFile");
    expect(await stored()).toEqual([uploaded.background.imageId]);
    const listed = await request(t.app).get("/api/storage/app-files").set(auth(owner.token)).expect(200);
    expect(listed.body.data.apps).toMatchObject([
      { app: "xenstart", label: "XenStart", groups: [{ label: "Page background", count: 1 }] },
    ]);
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
    await upload(initial).expect(409);
    expect(await stored()).toEqual([uploaded.background.imageId]);
    const replaced = (await upload(retained).expect(200)).body.data;
    expect(replaced.background.imageId).not.toBe(uploaded.background.imageId);
    expect(await stored()).toEqual([replaced.background.imageId]);
    await request(t.app).get(imagePath).set(auth(owner.token)).expect(404);

    const background = { ...replaced.background, imageId: null };
    const removed = (await save(owner.token, { ...replaced, background }).expect(200)).body.data;
    expect(removed.background.imageId).toBeNull();
    expect(await stored()).toEqual([]);
    await request(t.app).get(`${path}/background/${replaced.background.imageId}`).set(auth(owner.token)).expect(404);
    const restored = (await upload(removed).expect(200)).body.data;
    const url = "https://example.com/wallpaper.jpg";
    const remote = (await save(owner.token, { ...restored, background: { ...restored.background, url } }).expect(200))
      .body.data;
    expect(remote.background).toMatchObject({ url, imageId: null });
    expect(await stored()).toEqual([]);
  });

  it("refuses an upload from someone who can't store more, and still saves everything else", async () => {
    const { user, token } = await createUser();
    await UsageRecord.create({
      account: { type: "user", id: user._id },
      month: billingMonth(),
      center: "storage",
      units: 1e18,
    });
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    await request(t.app)
      .put(path)
      .set(auth(token))
      .field("config", JSON.stringify(defaultXenStartConfig()))
      .attach("background", png, "background.png")
      .expect(402);
    expect(await FileRecord.countDocuments({ uploadedBy: user._id })).toBe(0);
    await save(token, defaultXenStartConfig()).expect(200);
  });

  it("drops the background when the person's files are removed with their account", async () => {
    const { user, token } = await createUser();
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    await request(t.app)
      .put(path)
      .set(auth(token))
      .field("config", JSON.stringify(defaultXenStartConfig()))
      .attach("background", png, "background.png")
      .expect(200);
    expect(await removeAccountFiles(String(user._id))).toBe(1);
    expect((await get(token).expect(200)).body.data.background.imageId).toBeNull();
  });
});
