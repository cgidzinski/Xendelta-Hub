import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../../testing/testApp";

let t: TestApp;
let sent: Array<{ room: string; event: string; payload: any }> = [];
beforeAll(async () => {
  t = await startTestApp([() => import("../communities/index.js"), () => import("./index.js")]);
  const { SocketManager } = await import("../../infrastructure/SocketManager.js");
  (SocketManager.getInstance() as any).io = {
    to: (room: string) => ({ emit: (event: string, payload: any) => sent.push({ room, event, payload }) }),
    sockets: { adapter: { rooms: new Map() } },
  };
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);
beforeEach(() => {
  sent = [];
});

type U = Awaited<ReturnType<typeof createUser>>;
const as = (who: U) => ({ Authorization: `Bearer ${who.token}` });
const id = (u: U) => String(u.user._id);

/** A community with its owner `a`, a moderator `mod` (manage messages) and an ordinary member `b`, and its first channel. */
const setup = async () => {
  const [a, mod, b] = [await createUser(), await createUser(), await createUser()];
  const community = (await request(t.app).post("/api/communities").set(as(a)).send({ name: "Crew" })).body.data
    .community;
  const roles = (
    await request(t.app)
      .post(`/api/communities/${community._id}/roles`)
      .set(as(a))
      .send({ name: "mods", permissions: ["manageMessages"] })
  ).body.data.community.roles;
  const mods = roles.find((r: any) => r.name === "mods")._id;
  const { Community } = await import("../../models/community.js");
  await Community.updateOne(
    { _id: community._id },
    {
      $push: {
        members: {
          $each: [
            { user_id: id(mod), role: "member", roleIds: [mods] },
            { user_id: id(b), role: "member" },
          ],
        },
      },
    },
  );
  const [general] = (await request(t.app).get(`/api/communities/${community._id}/channels`).set(as(a))).body.data
    .channels;
  return { a, mod, b, channelId: general._id as string };
};
const base = (chatId: string) => `/api/chat/conversations/${chatId}`;
const send = async (who: U, chatId: string, body: string) =>
  (
    await request(t.app)
      .post(`${base(chatId)}/messages`)
      .set(as(who))
      .send({ body })
  ).body.data.message.seq as number;
const bulk = (who: U, chatId: string, body: unknown) =>
  request(t.app)
    .post(`${base(chatId)}/messages/bulk-delete`)
    .set(as(who))
    .send(body as object);
const bodies = async (who: U, chatId: string) =>
  (
    await request(t.app)
      .get(`${base(chatId)}/messages`)
      .set(as(who))
  ).body.data.messages
    .slice()
    .reverse()
    .map((m: any) => (m.deletedAt ? "(deleted)" : m.body));

describe("deleting messages in bulk", () => {
  it("deletes the messages picked, and tells the channel about each", async () => {
    const { mod, b, channelId } = await setup();
    const one = await send(b, channelId, "one");
    const two = await send(b, channelId, "two");
    await send(b, channelId, "three");
    sent = [];
    const res = await bulk(mod, channelId, { seqs: [one, two, two] });
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toEqual([one, two]);
    expect(await bodies(b, channelId)).toEqual(["(deleted)", "(deleted)", "three"]);
    const updates = sent.filter((e) => e.event === "chat:message_update" && e.room === `user:${id(b)}`);
    expect(updates.map((e) => e.payload.message.seq).sort()).toEqual([one, two]);
  });

  it("deletes the last few messages one person sent, and leaves everyone else's", async () => {
    const { a, mod, b, channelId } = await setup();
    await send(b, channelId, "b1");
    await send(a, channelId, "a1");
    await send(b, channelId, "b2");
    await send(b, channelId, "b3");
    const res = await bulk(mod, channelId, { fromUserId: id(b), count: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toHaveLength(2);
    expect(await bodies(a, channelId)).toEqual(["b1", "a1", "(deleted)", "(deleted)"]);
    // Asking again goes further back, past the ones already gone.
    await bulk(mod, channelId, { fromUserId: id(b), count: 100 });
    expect(await bodies(a, channelId)).toEqual(["(deleted)", "a1", "(deleted)", "(deleted)"]);
  });

  it("needs manage messages", async () => {
    const { a, b, channelId } = await setup();
    const seq = await send(a, channelId, "mine");
    expect((await bulk(b, channelId, { seqs: [seq] })).status).toBe(403);
    expect((await bulk(b, channelId, { fromUserId: id(a), count: 5 })).status).toBe(403);
    expect(await bodies(a, channelId)).toEqual(["mine"]);
    // The owner has it.
    expect((await bulk(a, channelId, { seqs: [seq] })).status).toBe(200);
  });

  it("refuses an empty, oversized or mixed request", async () => {
    const { a, b, channelId } = await setup();
    expect((await bulk(a, channelId, { seqs: [] })).status).toBe(400);
    expect((await bulk(a, channelId, { seqs: Array.from({ length: 101 }, (_, i) => i + 1) })).status).toBe(400);
    expect((await bulk(a, channelId, { fromUserId: id(b), count: 101 })).status).toBe(400);
    expect((await bulk(a, channelId, { fromUserId: "nope", count: 5 })).status).toBe(400);
    expect((await bulk(a, channelId, { seqs: [1], fromUserId: id(b), count: 5 })).status).toBe(400);
    expect((await bulk(a, channelId, {})).status).toBe(400);
  });

  it("works for the owner of a group chat, and not for its other members", async () => {
    const [a, b, c] = [await createUser(), await createUser(), await createUser()];
    const chat = (
      await request(t.app)
        .post("/api/chat/conversations")
        .set(as(a))
        .send({ userIds: [id(b), id(c)], name: "Group" })
    ).body.data.conversation._id as string;
    const seq = await send(c, chat, "hello");
    expect((await bulk(b, chat, { seqs: [seq] })).status).toBe(403);
    expect((await bulk(a, chat, { seqs: [seq] })).status).toBe(200);
  });
});
