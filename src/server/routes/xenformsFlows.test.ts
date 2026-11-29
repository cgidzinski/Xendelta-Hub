import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { startTestApp, createUser, type TestApp } from "../testing/testApp";
import { XenFormResponse } from "../models/xenForm";

// XenForms end to end through the real routes: build a form, share it, fill it in without an account, read the answers,
// and every rule a submission must pass (closed, required, branching, sign-in, one each, quiz marks, edit link).

let t: TestApp;
beforeAll(async () => {
  t = await startTestApp([() => import("./xenforms/index.js")]);
}, 180_000);
afterAll(async () => {
  await t?.stop();
}, 60_000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function newForm(token: string, template = "rsvp") {
  const res = await request(t.app).post("/api/xenforms/forms").set(auth(token)).send({ template });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data.form;
}

async function share(token: string, id: string): Promise<string> {
  const res = await request(t.app).post(`/api/xenforms/forms/${id}/share`).set(auth(token));
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data.form.share.token;
}

const update = (token: string, id: string, body: object) =>
  request(t.app).put(`/api/xenforms/forms/${id}`).set(auth(token)).send(body);

const submit = (link: string, answers: object, token?: string) => {
  const req = request(t.app).post(`/api/xenforms/public/${link}/responses`);
  return (token ? req.set(auth(token)) : req).send({ answers });
};

/** The RSVP template's question ids by title. */
function ids(form: any) {
  const items = form.content.sections.flatMap((s: any) => s.items);
  const byTitle = (title: string) => items.find((i: any) => i.title === title);
  const come = byTitle("Can you make it?");
  return {
    name: byTitle("Your name").id,
    come: come.id,
    yes: come.options.find((o: any) => o.label === "Yes").id,
    no: come.options.find((o: any) => o.label === "No").id,
    guests: byTitle("How many people are coming with you?").id,
  };
}

describe("XenForms flows", () => {
  it("builds, shares, collects anonymous answers and reports them", async () => {
    const owner = await createUser();
    const form = await newForm(owner.token);
    const q = ids(form);

    // Edit: rename, and change the questions (the version goes up).
    const content = structuredClone(form.content);
    content.sections[0].items[0].title = "Your full name";
    content.sections[1].items[0].required = true;
    const edited = await update(owner.token, form._id, { name: "Barbecue", content });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body.data.form).toMatchObject({ name: "Barbecue", version: form.version + 1 });

    // Not shared yet: the link doesn't exist.
    const link = await share(owner.token, form._id);
    const pub = await request(t.app).get(`/api/xenforms/public/${link}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.form).toMatchObject({ name: "Barbecue", closed_reason: null });
    expect(JSON.stringify(pub.body.data.form)).not.toContain("members");

    // A required answer missing: 400 naming the question.
    const missing = await submit(link, { [q.come]: { ids: [q.yes] } });
    expect(missing.status).toBe(400);
    expect(missing.body.errors).toHaveProperty(q.name);

    // "No" skips the details section, so a details answer sent anyway is dropped.
    const ok = await submit(link, { [q.name]: "Priya", [q.come]: { ids: [q.no] }, [q.guests]: 3 });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const saved = await XenFormResponse.findById(ok.body.data.response_id).lean();
    expect(saved?.answers).toEqual({ [q.name]: "Priya", [q.come]: { ids: [q.no] } });

    // "Yes" requires the details section's required question.
    const yes = await submit(link, { [q.name]: "Sam", [q.come]: { ids: [q.yes] } });
    expect(yes.status).toBe(400);
    expect(yes.body.errors).toHaveProperty(q.guests);
    expect((await submit(link, { [q.name]: "Sam", [q.come]: { ids: [q.yes] }, [q.guests]: 2 })).status).toBe(200);

    // The owner reads them: list, summary, CSV.
    const list = await request(t.app).get(`/api/xenforms/forms/${form._id}/responses`).set(auth(owner.token));
    expect(list.body.data.responses).toHaveLength(2);
    expect(list.body.data.total).toBe(2);
    const summary = await request(t.app)
      .get(`/api/xenforms/forms/${form._id}/responses/summary`)
      .set(auth(owner.token));
    const come = summary.body.data.summary.questions.find((s: any) => s.id === q.come);
    expect(come.counts.map((c: any) => c.count)).toEqual([1, 1, 0]);
    const csv = await request(t.app).get(`/api/xenforms/forms/${form._id}/responses/export`).set(auth(owner.token));
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.text).toContain('"Your full name"');
    expect(csv.text).toContain('"Priya"');

    // Delete one, then all.
    const one = list.body.data.responses[0]._id;
    expect(
      (await request(t.app).delete(`/api/xenforms/forms/${form._id}/responses/${one}`).set(auth(owner.token))).status,
    ).toBe(200);
    expect(
      (await request(t.app).delete(`/api/xenforms/forms/${form._id}/responses`).set(auth(owner.token))).status,
    ).toBe(200);
    expect(await XenFormResponse.countDocuments({ form_id: form._id })).toBe(0);

    // Deleting the form deletes its link.
    expect((await request(t.app).delete(`/api/xenforms/forms/${form._id}`).set(auth(owner.token))).status).toBe(200);
    expect((await request(t.app).get(`/api/xenforms/public/${link}`)).status).toBe(404);
  });

  it("keeps people to their roles", async () => {
    const owner = await createUser();
    const viewer = await createUser();
    const stranger = await createUser();
    const form = await newForm(owner.token);
    const add = await request(t.app)
      .post(`/api/xenforms/forms/${form._id}/members`)
      .set(auth(owner.token))
      .send({ userIds: [String(viewer.user._id)], role: "viewer" });
    expect(add.status, JSON.stringify(add.body)).toBe(200);

    expect((await request(t.app).get(`/api/xenforms/forms/${form._id}`).set(auth(viewer.token))).status).toBe(200);
    expect((await update(viewer.token, form._id, { name: "Mine now" })).status).toBe(403);
    expect((await request(t.app).get(`/api/xenforms/forms/${form._id}`).set(auth(stranger.token))).status).toBe(404);
    expect((await request(t.app).delete(`/api/xenforms/forms/${form._id}`).set(auth(viewer.token))).status).toBe(403);
    const lists = await request(t.app).get("/api/xenforms/forms").set(auth(viewer.token));
    expect(lists.body.data.forms.map((f: any) => f._id)).toContain(form._id);
  });

  it("refuses answers when closed, and asks for sign-in and one response each when set", async () => {
    const owner = await createUser();
    const person = await createUser();
    const form = await newForm(owner.token);
    const q = ids(form);
    const link = await share(owner.token, form._id);
    const answers = { [q.name]: "Jo", [q.come]: { ids: [q.no] } };

    await update(owner.token, form._id, { settings: { accepting: false } });
    const closed = await submit(link, answers);
    expect(closed.status).toBe(410);
    expect(closed.body.message).toMatch(/no longer accepting/);

    await update(owner.token, form._id, {
      settings: { accepting: true, close_at: new Date(Date.now() - 1000).toISOString() },
    });
    expect((await submit(link, answers)).status).toBe(410);

    // One each implies sign-in.
    const strict = await update(owner.token, form._id, { settings: { close_at: null, one_per_person: true } });
    expect(strict.body.data.form.settings).toMatchObject({ require_sign_in: true, one_per_person: true });
    expect((await submit(link, answers)).status).toBe(401);
    expect((await submit(link, answers, person.token)).status).toBe(200);
    expect((await submit(link, answers, person.token)).status).toBe(409);
    const list = await request(t.app).get(`/api/xenforms/forms/${form._id}/responses`).set(auth(owner.token));
    expect(list.body.data.responses[0].respondent).toBe(person.user.username);

    // A full form says so.
    await update(owner.token, form._id, { settings: { require_sign_in: false, max_responses: 1 } });
    expect((await submit(link, answers)).status).toBe(410);
  });

  it("marks a quiz, hides the key and notes until scores are released", async () => {
    const owner = await createUser();
    const form = await newForm(owner.token, "quiz");
    const question = form.content.sections[0].items[0];
    const right = question.options.find((o: any) => o.label === "Paris").id;
    const wrong = question.options.find((o: any) => o.label === "Lyon").id;
    await update(owner.token, form._id, { quiz: { release: "later" } });
    const link = await share(owner.token, form._id);

    const pub = await request(t.app).get(`/api/xenforms/public/${link}`);
    const shown = pub.body.data.form.content.sections[0].items[0];
    expect(shown.quiz).toEqual({ points: 1, answers: [] });
    expect(JSON.stringify(pub.body)).not.toContain("It's Paris.");

    const sent = await submit(link, { [question.id]: { ids: [wrong] } });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    expect(sent.body.data.result).toBeNull();
    const { response_id, edit_token } = sent.body.data;
    expect(edit_token).toBeTruthy();

    const own = () => request(t.app).get(`/api/xenforms/public/${link}/responses/${response_id}`).query({ edit_token });
    expect((await own()).body.data.result).toBeNull();

    const release = await request(t.app)
      .post(`/api/xenforms/forms/${form._id}/responses/release`)
      .set(auth(owner.token));
    expect(release.body.data.released).toBe(1);
    const result = (await own()).body.data.result;
    expect(result).toMatchObject({ score: 0, max: 1 });
    expect(result.questions[0]).toMatchObject({ correct: false, feedback: "It's Paris.", correct_answer: "Paris" });

    // Marked straight away when the form says so.
    await update(owner.token, form._id, { quiz: { release: "immediately" } });
    const now = await submit(link, { [question.id]: { ids: [right] } });
    expect(now.body.data.result).toMatchObject({ score: 1, max: 1 });

    // A wrong token never reads someone's answers.
    const bad = await request(t.app)
      .get(`/api/xenforms/public/${link}/responses/${response_id}`)
      .query({ edit_token: "x".repeat(32) });
    expect(bad.status).toBe(404);
  });

  it("lets a responder change their answers through their link, when allowed", async () => {
    const owner = await createUser();
    const form = await newForm(owner.token);
    const q = ids(form);
    await update(owner.token, form._id, { settings: { allow_edit: true } });
    const link = await share(owner.token, form._id);
    const sent = await submit(link, { [q.name]: "Al", [q.come]: { ids: [q.no] } });
    const { response_id, edit_token } = sent.body.data;
    const change = await request(t.app)
      .put(`/api/xenforms/public/${link}/responses/${response_id}`)
      .send({ edit_token, answers: { [q.name]: "Alex", [q.come]: { ids: [q.no] } } });
    expect(change.status, JSON.stringify(change.body)).toBe(200);
    expect((await XenFormResponse.findById(response_id).lean())?.answers).toMatchObject({ [q.name]: "Alex" });

    await update(owner.token, form._id, { settings: { allow_edit: false } });
    const refused = await request(t.app)
      .put(`/api/xenforms/public/${link}/responses/${response_id}`)
      .send({ edit_token, answers: { [q.name]: "Al", [q.come]: { ids: [q.no] } } });
    expect(refused.status).toBe(403);
  });

  it("turns bots away quietly and limits how often one visitor can submit", async () => {
    const owner = await createUser();
    const form = await newForm(owner.token);
    const q = ids(form);
    const link = await share(owner.token, form._id);
    const bot = await request(t.app)
      .post(`/api/xenforms/public/${link}/responses`)
      .send({ answers: { [q.name]: "Bot", [q.come]: { ids: [q.no] } }, website: "spam.example" });
    expect(bot.status).toBe(200);
    expect(await XenFormResponse.countDocuments({ form_id: form._id })).toBe(0);

    let last = 0;
    for (let i = 0; i < 21; i++) last = (await submit(link, { [q.name]: `P${i}`, [q.come]: { ids: [q.no] } })).status;
    expect(last).toBe(429);
  });
});
