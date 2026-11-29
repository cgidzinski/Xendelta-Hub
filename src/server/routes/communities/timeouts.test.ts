import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../../testing/testApp";

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp([() => import("./index.js"), () => import("../chat/index.js")]);
}, 180_000);

afterAll(async () => {
  await t?.stop();
}, 60_000);

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
type U = Awaited<ReturnType<typeof createUser>>;
const id = (u: U) => String(u.user._id);

const make = async (me: U) => {
  const res = await request(t.app).post("/api/communities").set(as(me.token)).send({ name: "Crew" });
  return res.body.data.community as any;
};
const addMember = async (communityId: string, who: U, roleIds: string[] = []) => {
  const { Community } = await import("../../models/community.js");
  await Community.updateOne(
    { _id: communityId },
    { $push: { members: { user_id: id(who), role: "member", roleIds } } },
  ).exec();
};
const newRole = async (communityId: string, me: U, name: string, permissions: string[]) =>
  (
    await request(t.app).post(`/api/communities/${communityId}/roles`).set(as(me.token)).send({ name, permissions })
  ).body.data.community.roles.find((r: any) => r.name === name)._id as string;
const timeout = (communityId: string, by: U, who: U, seconds: unknown) =>
  request(t.app)
    .put(`/api/communities/${communityId}/members/${id(who)}/timeout`)
    .set(as(by.token))
    .send({ seconds });
const endTimeout = (communityId: string, by: U, who: U) =>
  request(t.app)
    .delete(`/api/communities/${communityId}/members/${id(who)}/timeout`)
    .set(as(by.token));
const general = async (communityId: string, me: U) =>
  (await request(t.app).get(`/api/communities/${communityId}/channels`).set(as(me.token))).body.data.channels[0];
const post = (channelId: string, me: U, body = "hi") =>
  request(t.app).post(`/api/chat/conversations/${channelId}/messages`).set(as(me.token)).send({ body });

describe("timeouts", () => {
  it("someone timed out can read but not post, react or start a poll, until it is lifted", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await addMember(community._id, b);
    const channel = await general(community._id, a);
    const first = await post(channel._id, a, "hello");
    expect(first.status).toBe(200);
    const seq = first.body.data.message.seq;

    const res = await timeout(community._id, a, b, 600);
    expect(res.status).toBe(200);
    const member = res.body.data.community.members.find((m: any) => m.user_id === id(b));
    const until = Date.parse(member.timeoutUntil);
    expect(until).toBeGreaterThan(Date.now() + 590_000);
    expect(until).toBeLessThan(Date.now() + 610_000);

    const refused = await post(channel._id, b);
    expect(refused.status).toBe(403);
    expect(refused.body.message).toBe("You're timed out in this community for another 10 minutes.");
    expect(
      (
        await request(t.app)
          .put(`/api/chat/conversations/${channel._id}/messages/${seq}/reactions/${encodeURIComponent("👍")}`)
          .set(as(b.token))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(t.app)
          .post(`/api/chat/conversations/${channel._id}/polls`)
          .set(as(b.token))
          .send({ question: "Q?", options: ["a", "b"], multiple: false })
      ).status,
    ).toBe(403);
    const read = await request(t.app).get(`/api/chat/conversations/${channel._id}/messages`).set(as(b.token));
    expect(read.status).toBe(200);
    expect(read.body.data.messages.map((m: any) => m.body)).toContain("hello");

    const lifted = await endTimeout(community._id, a, b);
    expect(lifted.status).toBe(200);
    expect(lifted.body.data.community.members.find((m: any) => m.user_id === id(b)).timeoutUntil).toBeNull();
    expect((await post(channel._id, b)).status).toBe(200);
  });

  it("ends by itself", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await addMember(community._id, b);
    const channel = await general(community._id, a);
    await timeout(community._id, a, b, 60);
    expect((await post(channel._id, b)).status).toBe(403);
    const { Community } = await import("../../models/community.js");
    await Community.updateOne(
      { _id: community._id, "members.user_id": id(b) },
      { $set: { "members.$.timeoutUntil": new Date(Date.now() - 1000) } },
    ).exec();
    expect((await post(channel._id, b)).status).toBe(200);
  });

  it("survives roles being changed", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await addMember(community._id, b);
    const helper = await newRole(community._id, a, "helper", []);
    await timeout(community._id, a, b, 3600);
    await request(t.app)
      .put(`/api/communities/${community._id}/members/${id(b)}/roles`)
      .set(as(a.token))
      .send({ roleIds: [helper] });
    expect((await post((await general(community._id, a))._id, b)).status).toBe(403);
  });

  it("needs the timeout permission, and only works on people below you who aren't administrators", async () => {
    const [a, mod, peer, plain, admin] = [
      await createUser(),
      await createUser(),
      await createUser(),
      await createUser(),
      await createUser(),
    ];
    const community = await make(a);
    const admins = await newRole(community._id, a, "admins", ["administrator"]);
    const mods = await newRole(community._id, a, "mods", ["timeoutMembers"]);
    await addMember(community._id, mod, [mods]);
    await addMember(community._id, peer, [mods]);
    await addMember(community._id, plain);
    await addMember(community._id, admin, [admins]);

    expect((await timeout(community._id, plain, peer, 60)).status).toBe(403);
    expect((await endTimeout(community._id, plain, peer)).status).toBe(403);
    expect((await timeout(community._id, mod, a, 60)).status).toBe(400);
    expect((await timeout(community._id, mod, admin, 60)).status).toBe(400);
    expect((await timeout(community._id, a, admin, 60)).status).toBe(400);
    expect((await timeout(community._id, mod, mod, 60)).status).toBe(400);
    expect((await timeout(community._id, mod, peer, 60)).status).toBe(403);
    expect((await timeout(community._id, mod, plain, 60)).status).toBe(200);
    expect((await endTimeout(community._id, mod, plain)).status).toBe(200);
    // An administrator can, without being given the timeout permission.
    expect((await timeout(community._id, admin, plain, 60)).status).toBe(200);
  });

  it("is from a minute to a week", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await addMember(community._id, b);
    expect((await timeout(community._id, a, b, 59)).status).toBe(400);
    expect((await timeout(community._id, a, b, 7 * 24 * 3600 + 1)).status).toBe(400);
    expect((await timeout(community._id, a, b, 90.5)).status).toBe(400);
    expect((await timeout(community._id, a, b, "60")).status).toBe(400);
    expect((await timeout(community._id, a, b, 7 * 24 * 3600)).status).toBe(200);
    const stranger = await createUser();
    expect((await timeout(community._id, a, stranger, 60)).status).toBe(404);
  });
});
