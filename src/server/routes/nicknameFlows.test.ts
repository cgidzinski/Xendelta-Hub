import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// Nicknames in a community, end to end: set your own, clear it, have a moderator change it, and keep it when roles
// or the owner change.

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./communities/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const as = (u: U) => ({ Authorization: `Bearer ${u.token}` });
const id = (u: U) => String(u.user._id);

/** A community owned by `a` with ordinary members `b` and `c`. */
const setup = async () => {
  const [a, b, c, outsider] = [await createUser(), await createUser(), await createUser(), await createUser()];
  const community = (await request(t.app).post("/api/communities").set(as(a)).send({ name: "Crew" })).body.data
    .community;
  const { Community } = await import("../models/community.js");
  await Community.updateOne(
    { _id: community._id },
    { $push: { members: { $each: [id(b), id(c)].map((user_id) => ({ user_id, role: "member" })) } } },
  );
  return { a, b, c, outsider, communityId: community._id as string };
};
const nick = (who: U, communityId: string, target: string, nickname: unknown) =>
  request(t.app).put(`/api/communities/${communityId}/members/${target}/nickname`).set(as(who)).send({ nickname });
const nicknameOf = async (who: U, communityId: string, target: string) =>
  (
    (await request(t.app).get(`/api/communities/${communityId}`).set(as(who))).body.data.community.members as Array<{
      user_id: string;
      nickname?: string;
    }>
  ).find((m) => m.user_id === target)?.nickname;

describe("nicknames in a community", () => {
  it("lets anyone set and clear their own, and everyone in it sees it", async () => {
    const { b, c, communityId } = await setup();
    const set = await nick(b, communityId, id(b), "  Bee  ");
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    expect(await nicknameOf(c, communityId, id(b))).toBe("Bee");

    expect((await nick(b, communityId, id(b), "")).status).toBe(200);
    expect(await nicknameOf(c, communityId, id(b))).toBeUndefined();
  });

  it("checks the length and the shape", async () => {
    const { b, communityId } = await setup();
    expect((await nick(b, communityId, id(b), "x".repeat(33))).status).toBe(400);
    expect((await nick(b, communityId, id(b), 5)).status).toBe(400);
    expect((await nick(b, communityId, "nope", "Bee")).status).toBe(400);
  });

  it("needs manage nicknames, and a higher rank, to change someone else's", async () => {
    const { a, b, c, outsider, communityId } = await setup();
    expect((await nick(c, communityId, id(b), "Rude")).status).toBe(403);
    expect((await nick(outsider, communityId, id(b), "Rude")).status).toBe(404);

    // The owner can rename anyone.
    expect((await nick(a, communityId, id(b), "Bee")).status).toBe(200);
    // A moderator role with the permission can rename people below them, but not the owner.
    const made = await request(t.app)
      .post(`/api/communities/${communityId}/roles`)
      .set(as(a))
      .send({ name: "Mod", permissions: ["manageNicknames"] });
    const roleId = (made.body.data.community.roles as Array<{ _id: string; name: string }>).find(
      (r) => r.name === "Mod",
    )?._id as string;
    expect(roleId).toBeTruthy();
    const given = await request(t.app)
      .put(`/api/communities/${communityId}/members/${id(c)}/roles`)
      .set(as(a))
      .send({ roleIds: [roleId] });
    expect(given.status, JSON.stringify(given.body)).toBe(200);
    // Giving c a role kept b's nickname.
    expect(await nicknameOf(a, communityId, id(b))).toBe("Bee");

    expect((await nick(c, communityId, id(b), "B")).status).toBe(200);
    expect(await nicknameOf(a, communityId, id(b))).toBe("B");
    expect((await nick(c, communityId, id(a), "Boss")).status).toBe(403);
    expect((await nick(b, communityId, id(c), "Moddy")).status).toBe(403);
  });

  it("keeps nicknames when the community changes hands", async () => {
    const { a, b, communityId } = await setup();
    await nick(a, communityId, id(a), "Founder");
    await nick(b, communityId, id(b), "Bee");
    const handed = await request(t.app)
      .patch(`/api/communities/${communityId}/owner`)
      .set(as(a))
      .send({ userId: id(b) });
    expect(handed.status).toBe(200);
    expect(await nicknameOf(b, communityId, id(a))).toBe("Founder");
    expect(await nicknameOf(b, communityId, id(b))).toBe("Bee");
  });
});
