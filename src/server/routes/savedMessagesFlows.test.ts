import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// Saved messages, end to end: save from a chat and a channel, list them a page at a time with where they were said,
// unsave, and see a deleted message or a chat you left drop out of the list.

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./communities/index.js"), () => import("./chat/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const as = (u: U) => ({ Authorization: `Bearer ${u.token}` });
const id = (u: U) => String(u.user._id);
const base = (chatId: string) => `/api/chat/conversations/${chatId}`;
const send = async (who: U, chatId: string, body: string) =>
  (
    await request(t.app)
      .post(`${base(chatId)}/messages`)
      .set(as(who))
      .send({ body })
  ).body.data.message as {
    seq: number;
  };
const save = (who: U, chatId: string, seq: number) =>
  request(t.app)
    .put(`${base(chatId)}/messages/${seq}/save`)
    .set(as(who));
const unsave = (who: U, chatId: string, seq: number) =>
  request(t.app)
    .delete(`${base(chatId)}/messages/${seq}/save`)
    .set(as(who));
const list = (who: U, query = "") => request(t.app).get(`/api/chat/saved${query}`).set(as(who));
const groupOf = async (owner: U, others: U[]) =>
  (
    await request(t.app)
      .post("/api/chat/conversations")
      .set(as(owner))
      .send({ userIds: others.map(id), name: "Crew" })
  ).body.data.conversation._id as string;

describe("saved messages", () => {
  it("saves from a chat and a channel, newest first, with where each was said", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const chat = await groupOf(a, [b]);
    const first = await send(b, chat, "remember this");
    const community = (await request(t.app).post("/api/communities").set(as(a)).send({ name: "Club" })).body.data
      .community;
    const [general] = (await request(t.app).get(`/api/communities/${community._id}/channels`).set(as(a))).body.data
      .channels;
    const second = await send(a, general._id, "and this");

    expect((await save(a, chat, first.seq)).status).toBe(200);
    expect((await save(a, chat, first.seq)).status).toBe(200); // twice is one save
    expect((await save(a, general._id, second.seq)).status).toBe(200);

    const res = await list(a);
    expect(res.status).toBe(200);
    const saved = res.body.data.saved;
    expect(saved.map((s: { message: { body: string } }) => s.message.body)).toEqual(["and this", "remember this"]);
    expect(saved[0]).toMatchObject({ communityId: community._id, channelName: "general" });
    expect(saved[1]).toMatchObject({ communityId: null, channelName: null });
    expect(typeof saved[0].savedAt).toBe("string");
    expect(res.body.data.people.map((p: { _id: string }) => p._id).sort()).toEqual([id(a), id(b)].sort());

    // Which of this chat's messages I saved, for its menus. Nobody else sees my list.
    expect(
      (
        await request(t.app)
          .get(`${base(chat)}/saved`)
          .set(as(a))
      ).body.data.seqs,
    ).toEqual([first.seq]);
    expect((await list(b)).body.data.saved).toEqual([]);

    expect((await unsave(a, chat, first.seq)).status).toBe(200);
    expect((await list(a)).body.data.saved).toHaveLength(1);
  });

  it("pages through the list", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const chat = await groupOf(a, [b]);
    for (let i = 1; i <= 5; i++) await save(a, chat, (await send(a, chat, `m${i}`)).seq);
    const one = (await list(a, "?limit=2")).body.data;
    expect(one.saved.map((s: { message: { body: string } }) => s.message.body)).toEqual(["m5", "m4"]);
    const two = (await list(a, `?limit=2&cursor=${one.nextCursor}`)).body.data;
    expect(two.saved.map((s: { message: { body: string } }) => s.message.body)).toEqual(["m3", "m2"]);
    const three = (await list(a, `?limit=2&cursor=${two.nextCursor}`)).body.data;
    expect(three.saved.map((s: { message: { body: string } }) => s.message.body)).toEqual(["m1"]);
    expect(three.nextCursor).toBeNull();
    expect((await list(a, "?cursor=nope")).status).toBe(400);
    expect((await list(a, "?limit=500")).status).toBe(400);
  });

  it("drops a deleted message and a chat I can no longer read", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const chat = await groupOf(b, [a, await createUser()]);
    const kept = await send(b, chat, "kept");
    const doomed = await send(b, chat, "doomed");
    await save(a, chat, kept.seq);
    await save(a, chat, doomed.seq);
    await request(t.app)
      .delete(`${base(chat)}/messages/${doomed.seq}`)
      .set(as(b));
    expect((await list(a)).body.data.saved.map((s: { message: { body: string } }) => s.message.body)).toEqual(["kept"]);

    await request(t.app)
      .delete(`${base(chat)}/members/${id(a)}`)
      .set(as(a));
    expect((await list(a)).body.data.saved).toEqual([]);
  });

  it("refuses what can't be saved", async () => {
    const [a, b, outsider] = [await createUser(), await createUser(), await createUser()];
    const chat = await groupOf(a, [b]);
    const m = await send(a, chat, "hi");
    expect((await save(outsider, chat, m.seq)).status).toBe(404);
    expect((await save(a, chat, 999)).status).toBe(404);
    expect((await save(a, "nope", 1)).status).toBe(400);
    await request(t.app)
      .delete(`${base(chat)}/messages/${m.seq}`)
      .set(as(a));
    expect((await save(a, chat, m.seq)).status).toBe(400);
  });
});
