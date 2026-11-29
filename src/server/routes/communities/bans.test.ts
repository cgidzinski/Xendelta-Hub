import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../../testing/testApp";

let t: TestApp;
let sent: Array<{ room: string; event: string; payload: any }> = [];

beforeAll(async () => {
  t = await startTestApp([() => import("./index.js")]);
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
const ban = (communityId: string, by: U, who: U, body: Record<string, unknown> = {}) =>
  request(t.app)
    .put(`/api/communities/${communityId}/bans/${id(who)}`)
    .set(as(by.token))
    .send(body);
const unban = (communityId: string, by: U, who: U) =>
  request(t.app)
    .delete(`/api/communities/${communityId}/bans/${id(who)}`)
    .set(as(by.token));
const bans = (communityId: string, by: U) =>
  request(t.app).get(`/api/communities/${communityId}/bans`).set(as(by.token));
const invite = (communityId: string, by: U, to: U[]) =>
  request(t.app)
    .post(`/api/communities/${communityId}/invites`)
    .set(as(by.token))
    .send({ userIds: to.map(id) });
const answer = (communityId: string, u: U, accept: boolean) =>
  request(t.app).put(`/api/community-invites/${communityId}`).set(as(u.token)).send({ accept });

describe("banning", () => {
  it("takes the person out, lists them with the reason, and lifting it lets them be invited again", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await addMember(community._id, b);

    const res = await ban(community._id, a, b, { reason: "  spam  " });
    expect(res.status).toBe(200);
    expect(res.body.data.community.members.map((m: any) => m.user_id)).toEqual([id(a)]);
    expect(sent.some((e) => e.room === `user:${id(b)}` && e.event === "community:updated" && e.payload.removed)).toBe(
      true,
    );
    expect((await request(t.app).get(`/api/communities/${community._id}`).set(as(b.token))).status).toBe(404);

    const list = (await bans(community._id, a)).body.data.bans;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ reason: "spam", bannedBy: id(a) });
    expect(list[0].person._id).toBe(id(b));

    expect((await unban(community._id, a, b)).status).toBe(200);
    expect((await bans(community._id, a)).body.data.bans).toEqual([]);
    expect((await unban(community._id, a, b)).status).toBe(404);
    expect((await invite(community._id, a, [b])).body.data.invited).toBe(1);
    expect((await answer(community._id, b, true)).status).toBe(200);
  });

  it("a banned person can't be invited, and an invite they already had stops working", async () => {
    const [a, b, c] = [await createUser(), await createUser(), await createUser()];
    const community = await make(a);
    // c has an open invite when the ban lands; b is invited by someone who doesn't know about the ban.
    expect((await invite(community._id, a, [c])).status).toBe(200);
    expect((await ban(community._id, a, c)).status).toBe(200);
    expect(sent.some((e) => e.room === `user:${id(c)}` && e.event === "community:invite")).toBe(true);
    expect((await answer(community._id, c, true)).status).toBe(404);
    expect((await invite(community._id, a, [b, c])).status).toBe(403);

    // An invite that slipped through (made before the ban, then the ban recorded) still can't be accepted.
    const { CommunityInvite } = await import("../../models/communityInvite.js");
    await CommunityInvite.create({ communityId: community._id, userId: id(c), invitedBy: id(a) });
    const accept = await answer(community._id, c, true);
    expect(accept.status).toBe(403);
    expect(await CommunityInvite.countDocuments({ communityId: community._id, userId: id(c) })).toBe(0);
    expect((await request(t.app).get(`/api/communities/${community._id}`).set(as(c.token))).status).toBe(404);
  });

  it("can ban someone who already left", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    expect((await ban(community._id, a, b)).status).toBe(200);
    expect((await bans(community._id, a)).body.data.bans).toHaveLength(1);
    // Banning again just updates the reason.
    expect((await ban(community._id, a, b, { reason: "again" })).status).toBe(200);
    expect((await bans(community._id, a)).body.data.bans.map((x: any) => x.reason)).toEqual(["again"]);
  });

  it("needs the ban permission, and a mod can't ban the owner, themselves, or anyone at or above their rank", async () => {
    const [a, mod, peer, plain] = [await createUser(), await createUser(), await createUser(), await createUser()];
    const community = await make(a);
    const mods = await newRole(community._id, a, "mods", ["banMembers"]);
    await addMember(community._id, mod, [mods]);
    await addMember(community._id, peer, [mods]);
    await addMember(community._id, plain);

    expect((await ban(community._id, plain, peer)).status).toBe(403);
    expect((await bans(community._id, plain)).status).toBe(403);
    expect((await unban(community._id, plain, peer)).status).toBe(403);
    expect((await ban(community._id, mod, a)).status).toBe(400);
    expect((await ban(community._id, mod, mod)).status).toBe(400);
    expect((await ban(community._id, mod, peer)).status).toBe(403);
    expect((await ban(community._id, mod, plain)).status).toBe(200);
    expect((await bans(community._id, mod)).body.data.bans).toHaveLength(1);
  });

  it("an administrator can ban without being given the ban permission", async () => {
    const [a, admin, b] = [await createUser(), await createUser(), await createUser()];
    const community = await make(a);
    const admins = await newRole(community._id, a, "admins", ["administrator"]);
    await addMember(community._id, admin, [admins]);
    await addMember(community._id, b);
    expect((await ban(community._id, admin, b)).status).toBe(200);
  });

  it("validates the reason and the ids", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    expect((await ban(community._id, a, b, { reason: "x".repeat(201) })).status).toBe(400);
    expect(
      (await request(t.app).put(`/api/communities/${community._id}/bans/nope`).set(as(a.token)).send({})).status,
    ).toBe(400);
    expect(
      (
        await request(t.app)
          .put(`/api/communities/${community._id}/bans/64b64b64b64b64b64b64b64b`)
          .set(as(a.token))
          .send({})
      ).status,
    ).toBe(404);
  });

  it("deleting the community takes its bans with it", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const community = await make(a);
    await ban(community._id, a, b);
    expect((await request(t.app).delete(`/api/communities/${community._id}`).set(as(a.token))).status).toBe(200);
    const { CommunityBan } = await import("../../models/communityBan.js");
    expect(await CommunityBan.countDocuments({ communityId: community._id })).toBe(0);
  });
});

describe("removing people", () => {
  it("someone who can remove people can't remove anyone at or above their rank", async () => {
    const [a, mod, peer, plain] = [await createUser(), await createUser(), await createUser(), await createUser()];
    const community = await make(a);
    const mods = await newRole(community._id, a, "mods", ["kickMembers"]);
    await addMember(community._id, mod, [mods]);
    await addMember(community._id, peer, [mods]);
    await addMember(community._id, plain);
    const kick = (who: U) =>
      request(t.app)
        .delete(`/api/communities/${community._id}/members/${id(who)}`)
        .set(as(mod.token));
    expect((await kick(peer)).status).toBe(403);
    expect((await kick(plain)).status).toBe(200);
  });
});
