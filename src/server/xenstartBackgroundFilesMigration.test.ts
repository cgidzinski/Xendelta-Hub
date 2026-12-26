import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { defaultXenStartConfig } from "@shared/xenstart";
import { FileRecord } from "./models/fileRecord";
import { bucketView } from "./testing/storage";
import { createUser, startTestApp, type TestApp } from "./testing/testApp";
import * as migration from "../../migrations/1796500000000-xenstart-background-files";

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./routes/xenstart/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const pages = () => mongoose.connection.collection("xenstarts");
const page = (owner_id: string, image?: string) => ({
  ...defaultXenStartConfig(),
  background: { url: "", fit: "cover", dim: 72 },
  owner_id,
  revision: 4,
  ...(image && { backgroundImage: { id: randomUUID(), data: Buffer.from(image) } }),
});

describe("XenStart background files migration", () => {
  it("moves uploaded backgrounds to files their owners pay for, can be repeated, and goes back", async () => {
    const [{ user, token }, plain] = await Promise.all([createUser(), createUser()]);
    const owner = String(user._id);
    const gone = String(new mongoose.Types.ObjectId());
    await pages().insertMany([page(owner, "image"), page(String(plain.user._id)), page(gone, "nobody's")]);

    await migration.up(mongoose.connection);
    const once = await pages().find().toArray();
    await migration.up(mongoose.connection);
    expect(await pages().find().toArray()).toEqual(once);
    expect(once.map(({ revision }) => revision)).toEqual([5, 4, 5]);
    expect(once.every((doc) => !("backgroundImage" in doc))).toBe(true);

    // One file, on its owner's bill: a page without an image has none, and an account that is gone isn't billed.
    const [file, ...others] = await FileRecord.find().lean();
    expect(others).toEqual([]);
    expect(file).toMatchObject({
      size: 5,
      uploadedBy: user._id,
      payer: { type: "user", id: owner },
      space: { app: "xenstart", ref: owner },
      thumbStatus: "pending",
    });
    expect(bucketView("private").size).toBe(1);

    const get = (path = "") => request(t.app).get(`/api/xenstart${path}`).set("Authorization", `Bearer ${token}`);
    const { imageId } = (await get().expect(200)).body.data.background;
    expect(imageId).toBe(String(file._id));
    expect((await get(`/background/${imageId}`).expect(200)).body.toString()).toBe("image");

    await migration.down(mongoose.connection);
    await migration.down(mongoose.connection);
    const reverted = (await pages().findOne({ owner_id: owner }))!;
    expect(reverted.backgroundImage.data.buffer.toString()).toBe("image");
    expect(reverted).not.toHaveProperty("backgroundFile");
    expect(await FileRecord.countDocuments()).toBe(0);
    expect(bucketView("private").size).toBe(0);
  });
});
