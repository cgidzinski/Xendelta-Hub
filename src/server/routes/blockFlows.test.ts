import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// Blocking someone, end to end: the list in settings, and every place a block has to hold (starting a chat, writing
// in a one-to-one chat, inviting to a community, adding to a shared space), in both directions.

let t: TestApp;
let events: Array<{ room: string; event: string; payload: any }> = [];
beforeAll(async () => {
  t = await startTestApp([
    () => import("./people.js"),
    () => import("./chat/index.js"),
    () => import("./communities/index.js"),
    () => import("./xensplit.js"),
  ]);
  const { SocketManager } = await import("../infrastructure/SocketManager.js");
  (SocketManager.getInstance() as any).io = {
    to: (room: string) => ({ emit: (event: string, payload: any) => events.push({ room, event, payload }) }),
    sockets: { adapter: { rooms: new Map() } },
  };
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const as = (u: U) => ({ Authorization: `Bearer ${u.token}` });
const id = (u: U) => String(u.user._id);
const block = (who: U, target: string) => request(t.app).put(`/api/user/blocks/${target}`).set(as(who));
const unblock = (who: U, target: string) => request(t.app).delete(`/api/user/blocks/${target}`).set(as(who));
const startChat = (who: U, userIds: string[], name?: string) =>
  request(t.app)
    .post("/api/chat/conversations")
    .set(as(who))
    .send({ userIds, ...(name ? { name } : {}) });
const send = (who: U, chatId: string, body: string) =>
  request(t.app).post(`/api/chat/conversations/${chatId}/messages`).set(as(who)).send({ body });

describe("blocking someone", () => {
  it("lists, refuses nonsense, and unblocks", async () => {
    const [a, b] = [await createUser(), await createUser()];
    expect((await block(a, id(a))).status).toBe(400);
    expect((await block(a, "not-an-id")).status).toBe(400);
    expect((await block(a, "64b7f0000000000000000000")).status).toBe(404);

    expect((await block(a, id(b))).status).toBe(200);
    expect((await block(a, id(b))).status).toBe(200); // twice is harmless
    const list = await request(t.app).get("/api/user/blocks").set(as(a));
    expect(list.body.data.people.map((p: { _id: string }) => p._id)).toEqual([id(b)]);
    expect(list.body.data.people[0]).not.toHaveProperty("email");
    expect(
      (
        await request(t.app)
          .get(`/api/users/${id(b)}`)
          .set(as(a))
      ).body.data.blocked,
    ).toBe(true);
    // The person blocked can't tell from the profile.
    expect(
      (
        await request(t.app)
          .get(`/api/users/${id(a)}`)
          .set(as(b))
      ).body.data.blocked,
    ).toBe(false);

    expect((await unblock(a, id(b))).status).toBe(200);
    expect((await request(t.app).get("/api/user/blocks").set(as(a))).body.data.people).toEqual([]);
  });

  it("stops a one-to-one chat both ways, and lifting it opens it again", async () => {
    const [a, b] = [await createUser(), await createUser()];
    const dm = (await startChat(a, [id(b)])).body.data.conversation._id as string;
    expect((await send(b, dm, "hi")).status).toBe(200);

    await block(a, id(b));
    expect((await send(b, dm, "hello?")).status).toBe(403);
    expect((await send(a, dm, "bye")).status).toBe(403);
    expect((await startChat(b, [id(a)])).status).toBe(403);
    expect((await startChat(a, [id(b)])).status).toBe(403);
    // The history is still there to read.
    expect((await request(t.app).get(`/api/chat/conversations/${dm}/messages`).set(as(a))).status).toBe(200);

    await unblock(a, id(b));
    expect((await send(b, dm, "back")).status).toBe(200);
  });

  it("keeps a group chat open but stops adding them to new ones", async () => {
    const [a, b, c] = [await createUser(), await createUser(), await createUser()];
    const group = (await startChat(a, [id(b), id(c)], "Crew")).body.data.conversation._id as string;
    await block(b, id(a));
    expect((await send(a, group, "still here")).status).toBe(200);
    expect((await send(b, group, "me too")).status).toBe(200);
    expect((await startChat(a, [id(b), id(c)], "Another")).status).toBe(403);
    const added = await request(t.app)
      .post(`/api/chat/conversations/${(await startChat(a, [id(c)], "Two")).body.data.conversation._id}/members`)
      .set(as(a))
      .send({ userIds: [id(b)] });
    expect(added.status).toBe(403);
  });

  it("stops community invites and being added to shared spaces", async () => {
    const [a, b] = [await createUser(), await createUser()];
    await block(b, id(a));
    const community = (await request(t.app).post("/api/communities").set(as(a)).send({ name: "Club" })).body.data
      .community;
    const invite = await request(t.app)
      .post(`/api/communities/${community._id}/invites`)
      .set(as(a))
      .send({ userIds: [id(b)] });
    expect(invite.status).toBe(403);
    expect((await request(t.app).get("/api/community-invites").set(as(b))).body.data.invites).toEqual([]);

    const group = await request(t.app)
      .post("/api/xensplit/groups")
      .set(as(a))
      .send({ name: "Trip", memberIds: [id(b)] });
    expect(group.status).toBe(403);
  });
});

describe("your other tabs", () => {
  it("hear a block and an unblock, and the blocked person hears nothing", async () => {
    const [a, b] = [await createUser(), await createUser()];
    events = [];
    expect((await block(a, id(b))).status).toBe(200);
    expect((await unblock(a, id(b))).status).toBe(200);
    const heard = events.filter((e) => e.event === "people:blocks");
    expect(heard).toEqual([
      { room: `user:${id(a)}`, event: "people:blocks", payload: { userId: id(b), blocked: true } },
      { room: `user:${id(a)}`, event: "people:blocks", payload: { userId: id(b), blocked: false } },
    ]);
  });
});
