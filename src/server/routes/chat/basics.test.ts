import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../../testing/testApp";

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("../communities/index.js"), () => import("./index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const as = (who: U) => ({ Authorization: `Bearer ${who.token}` });
const id = (u: U) => String(u.user._id);

/** A community with its owner `a` and an ordinary member `b`, and its first channel. */
const setup = async () => {
  const [a, b, outsider] = [await createUser(), await createUser(), await createUser()];
  const community = (await request(t.app).post("/api/communities").set(as(a)).send({ name: "Crew" })).body.data
    .community;
  const { Community } = await import("../../models/community.js");
  await Community.updateOne({ _id: community._id }, { $push: { members: { user_id: id(b), role: "member" } } });
  const [general] = (await request(t.app).get(`/api/communities/${community._id}/channels`).set(as(a))).body.data
    .channels;
  return { a, b, outsider, communityId: community._id as string, channelId: general._id as string };
};
const base = (chatId: string) => `/api/chat/conversations/${chatId}`;
const send = (who: U, chatId: string, body: string) =>
  request(t.app)
    .post(`${base(chatId)}/messages`)
    .set(as(who))
    .send({ body });
const channel = async (who: U, communityId: string) =>
  (await request(t.app).get(`/api/communities/${communityId}/channels`).set(as(who))).body.data.channels[0];

describe("muting for a while", () => {
  const mute = (who: U, chatId: string, body: Record<string, unknown>) =>
    request(t.app)
      .patch(`${base(chatId)}/me`)
      .set(as(who))
      .send(body);

  it("says when a timed mute ends, and nothing for one with no end", async () => {
    const { b, communityId, channelId } = await setup();
    expect((await mute(b, channelId, { muted: true, muteMinutes: 15 })).status).toBe(200);
    const timed = await channel(b, communityId);
    expect(timed.muted).toBe(true);
    const minutes = (Date.parse(timed.mutedUntil) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);

    await mute(b, channelId, { muted: true });
    expect(await channel(b, communityId)).toMatchObject({ muted: true, mutedUntil: null });
    await mute(b, channelId, { muted: false });
    expect(await channel(b, communityId)).toMatchObject({ muted: false, mutedUntil: null });
  });

  it("refuses a length that makes no sense", async () => {
    const { b, channelId } = await setup();
    expect((await mute(b, channelId, { muted: true, muteMinutes: 0 })).status).toBe(400);
    expect((await mute(b, channelId, { muted: true, muteMinutes: 1_000_000 })).status).toBe(400);
  });
});

describe("unread, on purpose", () => {
  const read = (who: U, chatId: string, seq: number) =>
    request(t.app)
      .post(`${base(chatId)}/read`)
      .set(as(who))
      .send({ seq });
  const unread = (who: U, chatId: string, seq: number) =>
    request(t.app)
      .post(`${base(chatId)}/unread`)
      .set(as(who))
      .send({ seq });

  it("counts a message and the ones after it as unread again, for me only", async () => {
    const { a, b, communityId, channelId } = await setup();
    const first = (await send(a, channelId, "one")).body.data.message;
    await send(a, channelId, "two");
    await send(a, channelId, "three");
    await read(b, channelId, first.seq + 2);
    expect((await channel(b, communityId)).unread).toBe(0);

    expect((await unread(b, channelId, first.seq + 1)).status).toBe(200);
    expect((await channel(b, communityId)).unread).toBe(2);
    expect((await channel(a, communityId)).unread).toBe(0);
  });

  it("works in a direct message, and not for someone outside the chat", async () => {
    const { a, b, outsider } = await setup();
    const chat = (
      await request(t.app)
        .post("/api/chat/conversations")
        .set(as(a))
        .send({ userIds: [id(b)] })
    ).body.data.conversation;
    const m = (await send(a, chat._id, "hello")).body.data.message;
    await read(b, chat._id, m.seq);
    expect((await unread(b, chat._id, m.seq)).status).toBe(200);
    const mine = (await request(t.app).get(base(chat._id)).set(as(b))).body.data.conversation;
    expect(mine.unread).toBe(1);
    expect((await unread(outsider, chat._id, m.seq)).status).toBe(404);
  });

  it("marks every channel of a community as read", async () => {
    const { a, b, outsider, communityId, channelId } = await setup();
    const other = (
      await request(t.app).post(`/api/communities/${communityId}/channels`).set(as(a)).send({ name: "plans" })
    ).body.data.channel;
    await send(a, channelId, "one");
    await send(a, other._id, "two");
    const list = async () =>
      (await request(t.app).get(`/api/communities/${communityId}/channels`).set(as(b))).body.data.channels as any[];
    expect((await list()).map((c) => c.unread)).toEqual([1, 1]);

    const res = await request(t.app).post(`/api/communities/${communityId}/read`).set(as(b));
    expect(res.body.data).toEqual({ channels: 2 });
    expect((await list()).map((c) => c.unread)).toEqual([0, 0]);
    expect((await request(t.app).post(`/api/communities/${communityId}/read`).set(as(outsider))).status).toBe(404);
  });
});

describe("slowmode", () => {
  const slow = (who: U, communityId: string, channelId: string, slowmodeSeconds: number) =>
    request(t.app)
      .patch(`/api/communities/${communityId}/channels/${channelId}`)
      .set(as(who))
      .send({ slowmodeSeconds });

  it("makes a member wait between messages, but not someone who manages messages", async () => {
    const { a, b, communityId, channelId } = await setup();
    expect((await slow(a, communityId, channelId, 30)).status).toBe(200);
    expect((await channel(b, communityId)).slowmodeSeconds).toBe(30);

    expect((await send(b, channelId, "one")).status).toBe(200);
    const refused = await send(b, channelId, "two");
    expect(refused.status).toBe(429);
    expect(refused.body.message).toMatch(/again in \d+ seconds?/);
    const poll = await request(t.app)
      .post(`${base(channelId)}/polls`)
      .set(as(b))
      .send({ question: "Q?", options: ["a", "b"], multiple: false });
    expect(poll.status).toBe(429);

    expect((await send(a, channelId, "one")).status).toBe(200);
    expect((await send(a, channelId, "two")).status).toBe(200);
  });

  it("lets one of two messages sent at once through", async () => {
    const { a, b, communityId, channelId } = await setup();
    await slow(a, communityId, channelId, 30);
    const both = await Promise.all([send(b, channelId, "one"), send(b, channelId, "two")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 429]);
  });

  it("answers a retried send with the stored message, and stops once it is off", async () => {
    const { a, b, communityId, channelId } = await setup();
    await slow(a, communityId, channelId, 30);
    const retry = () =>
      request(t.app)
        .post(`${base(channelId)}/messages`)
        .set(as(b))
        .send({ body: "once", clientId: "client-retry-1" });
    expect((await retry()).status).toBe(200);
    expect((await retry()).status).toBe(200);
    await slow(a, communityId, channelId, 0);
    expect((await send(b, channelId, "two")).status).toBe(200);
  });

  it("is set only to a listed wait, by someone who manages channels", async () => {
    const { a, b, communityId, channelId } = await setup();
    expect((await slow(a, communityId, channelId, 7)).status).toBe(400);
    expect((await slow(b, communityId, channelId, 30)).status).toBe(403);
  });
});

describe("edit history", () => {
  const edit = (who: U, chatId: string, seq: number, body: string) =>
    request(t.app)
      .patch(`${base(chatId)}/messages/${seq}`)
      .set(as(who))
      .send({ body });
  const history = (who: U, chatId: string, seq: number) =>
    request(t.app)
      .get(`${base(chatId)}/messages/${seq}/history`)
      .set(as(who));

  it("keeps what a message said before, oldest first, for anyone who can read it", async () => {
    const { a, b, outsider, channelId } = await setup();
    const m = (await send(a, channelId, "first")).body.data.message;
    expect((await history(b, channelId, m.seq)).body.data.versions).toEqual([]);
    await edit(a, channelId, m.seq, "second");
    await edit(a, channelId, m.seq, "second"); // nothing changed, so nothing to keep
    const edited = (await edit(a, channelId, m.seq, "third")).body.data.message;
    expect(edited).not.toHaveProperty("edits");

    const versions = (await history(b, channelId, m.seq)).body.data.versions;
    expect(versions.map((v: any) => v.body)).toEqual(["first", "second"]);
    expect(versions[0].at).toBe(m.createdAt);
    expect((await history(outsider, channelId, m.seq)).status).toBe(404);
  });

  it("goes when the message is deleted", async () => {
    const { a, channelId } = await setup();
    const m = (await send(a, channelId, "secret")).body.data.message;
    await edit(a, channelId, m.seq, "less secret");
    await request(t.app)
      .delete(`${base(channelId)}/messages/${m.seq}`)
      .set(as(a));
    expect((await history(a, channelId, m.seq)).status).toBe(404);
    const { Message } = await import("../../models/message.js");
    const stored = await Message.findOne({ conversationId: channelId, seq: m.seq }).select("+edits").lean();
    expect(stored?.edits).toBeUndefined();
  });
});
