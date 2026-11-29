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
