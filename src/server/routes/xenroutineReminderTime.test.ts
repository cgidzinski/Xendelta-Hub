import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";

// A reminder time for one routine (per person), and starting a routine on a future date.
let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./xenroutine.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

type U = Awaited<ReturnType<typeof createUser>>;
const auth = (who: U) => ({ Authorization: `Bearer ${who.token}` });
const create = (who: U, body: object) =>
  request(t.app)
    .post("/api/xenroutine/routines")
    .set(auth(who))
    .send({ name: "Bins", interval: { every: 1, unit: "weeks" }, ...body });
const setNotifications = (who: U, id: string, body: object) =>
  request(t.app).put(`/api/xenroutine/routines/${id}/notifications`).set(auth(who)).send(body);

describe("reminder time per routine", () => {
  it("is unset by default, can be set and cleared, and rejects a bad hour", async () => {
    const me = await createUser();
    const made = await create(me, {});
    const id = made.body.data.routine._id;
    expect(made.body.data.routine.my_notifications.remind_hour).toBeNull();

    const set = await setNotifications(me, id, { remind_hour: 19 });
    expect(set.status).toBe(200);
    expect(set.body.data.routine.my_notifications.remind_hour).toBe(19);

    const bad = await setNotifications(me, id, { remind_hour: 24 });
    expect(bad.status).toBe(400);

    const cleared = await setNotifications(me, id, { remind_hour: null });
    expect(cleared.body.data.routine.my_notifications.remind_hour).toBeNull();
  });

  it("can be picked when creating the routine", async () => {
    const me = await createUser();
    const made = await create(me, { remind_hour: 7 });
    expect(made.status).toBe(201);
    expect(made.body.data.routine.my_notifications.remind_hour).toBe(7);
  });

  it("is each person's own on a shared routine", async () => {
    const owner = await createUser();
    const other = await createUser();
    const made = await create(owner, { remind_hour: 7 });
    const id = made.body.data.routine._id;
    await request(t.app)
      .post(`/api/xenroutine/routines/${id}/share`)
      .set(auth(owner))
      .send({ userIds: [other.user._id.toString()] });
    const mine = await setNotifications(other, id, { remind_hour: 20 });
    expect(mine.body.data.routine.my_notifications.remind_hour).toBe(20);
    const list = await request(t.app).get("/api/xenroutine/routines").set(auth(owner));
    expect(list.body.data.routines.find((r: any) => r._id === id).my_notifications.remind_hour).toBe(7);
  });
});

describe("starting on a future date", () => {
  it("keeps the future date as the first due date", async () => {
    const me = await createUser();
    const start = new Date(Date.now() + 30 * 86_400_000);
    const made = await create(me, { due_at: start.toISOString() });
    expect(made.status).toBe(201);
    expect(new Date(made.body.data.routine.due_at).getTime()).toBe(start.getTime());
    expect(made.body.data.routine.status).toBe("ok");
  });
});
