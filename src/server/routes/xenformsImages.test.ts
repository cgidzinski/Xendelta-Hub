import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";
import { bucketView } from "../testing/storage";
import { FileRecord } from "../models/fileRecord";
import { recordUsage } from "../billing/usage";
import { userAccount } from "../billing/ledger";

// A form's pictures (header and image blocks) are paid for by the form's owner, whoever adds them: a collaborator's
// upload is on the owner's bill and checked against the owner's allowance. Real routes, models and Mongo; storage is
// the in-memory buckets.
const priv = bucketView("private");
vi.mock("../utils/storageUtils.js", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  generateSignedUrl: vi.fn(async (path: string) => `https://example.test/signed/${path}`),
}));

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./xenforms/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);
beforeEach(() => priv.clear());

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const GB = 1024 ** 3;
/** Far past the free allowance for this month. */
const exhaust = (userId: unknown) => recordUsage(userAccount(String(userId)), "storage", 1_000 * GB * 30);

async function setup() {
  const owner = await createUser();
  const editor = await createUser();
  const created = await request(t.app).post("/api/xenforms/forms").set(auth(owner.token)).send({ template: "blank" });
  const form = created.body.data.form;
  await request(t.app)
    .post(`/api/xenforms/forms/${form._id}/members`)
    .set(auth(owner.token))
    .send({ userIds: [String(editor.user._id)], role: "editor" });
  const upload = (token: string, path = "images") => {
    const url = `/api/xenforms/forms/${form._id}/${path}`;
    const req = path === "header" ? request(t.app).put(url) : request(t.app).post(url);
    return req.set(auth(token)).attach("image", PNG, { filename: "garden.png", contentType: "image/png" });
  };
  /** Puts an image block for `fileId` at the end of the first section. */
  const place = (token: string, fileId: string, content = form.content) => {
    const next = structuredClone(content);
    next.sections[0].items.push({ kind: "image", id: `img${fileId.slice(-6)}`, fileId, alt: "The garden" });
    return request(t.app).put(`/api/xenforms/forms/${form._id}`).set(auth(token)).send({ content: next });
  };
  return { owner, editor, form, upload, place };
}

describe("XenForms pictures", () => {
  it("charges the owner for a collaborator's picture, and the collaborator still sees it as theirs", async () => {
    const { owner, editor, upload } = await setup();
    const res = await upload(editor.token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const record = await FileRecord.findById(res.body.data.file_id).lean();
    expect(record?.payer).toEqual({ type: "user", id: String(owner.user._id) });
    expect(String(record?.uploadedBy)).toBe(String(editor.user._id));
    expect(record?.space).toEqual({ app: "xenforms", ref: expect.any(String) });
  });

  it("checks the owner's allowance, not the uploader's", async () => {
    const { owner, editor, upload } = await setup();
    await exhaust(editor.user._id);
    expect((await upload(editor.token)).status).toBe(200);

    await exhaust(owner.user._id);
    const refused = await upload(editor.token);
    expect(refused.status).toBe(402);
    expect(refused.body.message).toBe("The form's owner has used their free allowance for pictures this month.");
    // The owner hears it in their own words.
    expect((await upload(owner.token)).body.message).toMatch(/You've used your free allowance/);
  });

  it("shows a placed picture on the public page through a signed link", async () => {
    const { owner, form, upload, place } = await setup();
    const fileId = (await upload(owner.token)).body.data.file_id;
    const placed = await place(owner.token, fileId);
    expect(placed.status, JSON.stringify(placed.body)).toBe(200);
    const shared = await request(t.app).post(`/api/xenforms/forms/${form._id}/share`).set(auth(owner.token));
    const pub = await request(t.app).get(`/api/xenforms/public/${shared.body.data.form.share.token}`);
    expect(pub.body.data.form.pictures[fileId].url).toMatch(/^https:\/\/example\.test\/signed\//);
  });

  it("refuses a picture that belongs to another form", async () => {
    const a = await setup();
    const b = await setup();
    const elsewhere = (await b.upload(b.owner.token)).body.data.file_id;
    const res = await a.place(a.owner.token, elsewhere);
    expect(res.status).toBe(400);
  });

  it("deletes a picture when its block is removed, and every picture with the form", async () => {
    const { owner, form, upload, place } = await setup();
    const first = (await upload(owner.token)).body.data.file_id;
    const second = (await upload(owner.token)).body.data.file_id;
    const withFirst = (await place(owner.token, first)).body.data.form.content;
    const withBoth = (await place(owner.token, second, withFirst)).body.data.form.content;
    expect(priv.size).toBe(2);

    const without = structuredClone(withBoth);
    without.sections[0].items = without.sections[0].items.filter((i: any) => i.fileId !== first);
    await request(t.app).put(`/api/xenforms/forms/${form._id}`).set(auth(owner.token)).send({ content: without });
    expect(await FileRecord.exists({ _id: first })).toBeNull();
    expect(await FileRecord.exists({ _id: second })).not.toBeNull();

    await request(t.app).delete(`/api/xenforms/forms/${form._id}`).set(auth(owner.token));
    expect(await FileRecord.exists({ _id: second })).toBeNull();
    expect(priv.size).toBe(0);
  });

  it("moves the pictures to the new owner when the form is handed over", async () => {
    const { owner, editor, form, upload } = await setup();
    const header = await upload(editor.token, "header");
    expect(header.status, JSON.stringify(header.body)).toBe(200);
    const block = (await upload(owner.token)).body.data.file_id;
    const handed = await request(t.app)
      .put(`/api/xenforms/forms/${form._id}/members/${editor.user._id}`)
      .set(auth(owner.token))
      .send({ role: "owner" });
    expect(handed.status, JSON.stringify(handed.body)).toBe(200);
    const records = await FileRecord.find({ "space.app": "xenforms", "space.ref": form._id }).lean();
    expect(records.map((r) => r.payer)).toEqual(records.map(() => ({ type: "user", id: String(editor.user._id) })));
    expect(records.map((r) => String(r._id))).toContain(block);
  });

  it("gives a copy its own pictures, paid for by whoever copied it", async () => {
    const { owner, editor, form, upload, place } = await setup();
    const fileId = (await upload(owner.token)).body.data.file_id;
    await place(owner.token, fileId);
    const copy = await request(t.app).post(`/api/xenforms/forms/${form._id}/duplicate`).set(auth(editor.token));
    expect(copy.status, JSON.stringify(copy.body)).toBe(200);
    const copied = copy.body.data.form.content.sections[0].items.find((i: any) => i.kind === "image");
    expect(copied.fileId).not.toBe(fileId);
    const record = await FileRecord.findById(copied.fileId).lean();
    expect(record?.payer).toEqual({ type: "user", id: String(editor.user._id) });
    expect(record?.space?.ref).toBe(copy.body.data.form._id);
  });
});
