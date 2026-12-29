import assert from "node:assert/strict";
import { test } from "node:test";
import { createStudioFixture } from "./fixtures/studioTickets.mjs";

test("Studio ticket HTTP integration with isolated MongoDB", {
  skip: !process.env.STUDIO_TEST_MONGO_URL && "Set STUDIO_TEST_MONGO_URL to run isolated MongoDB tests"
}, async (suite) => {
  const fixture = await createStudioFixture();
  suite.after(fixture.disconnect);
  const { source, reply, unrelated, forged, feedback, general, adminToken, userToken, expiredToken } = fixture;

  const call = async (path = "", { token = adminToken, method = "GET", body, inbox = false } = {}) => {
    const response = await fetch(`${fixture.url}/admin/${inbox ? "inbound-emails" : "tickets"}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.headers.get("cache-control"), "no-store, private");
    const packet = await response.json();
    return { code: response.status, data: packet.data, packet };
  };
  const ok = async (path, options, status = 200) => {
    const response = await call(path, options);
    assert.equal(response.code, status, response.packet.message);
    return response.data;
  };
  const create = (emailId) => call("", { method: "POST", body: { emailId } });
  let ticketId;
  const detail = () => ok(`/${ticketId}`);
  const change = (action, revision, fields, method = "PATCH") =>
    call(`/${ticketId}/${action}`, { method, body: { revision, ...fields } });

  await suite.test("rejects anonymous, ordinary, and expired sessions across routes", async () => {
    assert.equal((await call("", { token: null })).code, 401);
    assert.equal((await call("/summary", { token: userToken })).code, 403);
    assert.equal((await call("/assignees", { token: expiredToken })).code, 401);
    assert.equal((await call("", { token: userToken, method: "POST", body: { emailId: source.id } })).code, 403);
  });

  await suite.test("conversion is idempotent and unique under concurrent requests", async () => {
    assert.equal((await create(general.id)).code, 422);
    const responses = await Promise.all(Array.from({ length: 8 }, () => create(source.id)));
    assert.equal(responses.filter((entry) => entry.code === 201).length, 1);
    assert.equal(responses.filter((entry) => entry.code === 200).length, 7);
    ticketId = responses[0].data._id;
    assert.ok(responses.every((entry) => entry.data._id === ticketId));
    assert.equal(await fixture.countTickets({ originalEmail: source._id }), 1);
    assert.match(responses[0].data.reference, /^UW-[A-Z\d]{4}-[A-Z\d]{4}$/);
    assert.equal((await ok(`/by-email/${source.id}`))._id, ticketId);
    assert.equal((await ok(`/${source.id}`, { inbox: true })).isArchived, false);
  });

  await suite.test("checks revisions, lifecycle transitions, priority and assignment", async () => {
    assert.equal((await change("status", 0, { status: "closed" })).code, 422);
    const races = await Promise.all([change("status", 0, { status: "in_progress" }), change("priority", 0, { priority: "high" })]);
    assert.deepEqual(races.map((entry) => entry.code).sort(), [200, 409]);
    let current = await detail();
    if (current.status === "open") assert.equal((await change("status", current.revision, { status: "in_progress" })).code, 200);
    current = await detail();
    if (current.priority !== "high") assert.equal((await change("priority", current.revision, { priority: "high" })).code, 200);
    current = await detail();
    assert.equal((await change("assignment", current.revision, { assignedTo: fixture.user.id })).code, 422);
    assert.equal((await change("assignment", current.revision, { assignedTo: fixture.agent.id })).code, 200);
    current = await detail();
    assert.equal(current.assignedTo, fixture.agent.id);
    for (const status of ["waiting_for_user", "resolved", "closed", "open"]) {
      const response = await change("status", current.revision, { status });
      assert.equal(response.code, 200, response.packet.message);
      current = response.data;
      assert.equal(current.status, status);
      if (status === "resolved") assert.ok(current.resolvedAt);
      if (status === "closed") assert.ok(current.closedAt);
    }
    assert.equal(current.resolvedAt, null);
    assert.equal(current.closedAt, null);
    assert.equal(current.priority, "high");
  });

  await suite.test("notes are separate and activity records actor, ordering and changes", async () => {
    const privateBody = "PRIVATE synthetic investigation";
    assert.equal((await change("notes", (await detail()).revision, { body: privateBody, actor: fixture.user.id }, "POST")).code, 400);
    const response = await change("notes", (await detail()).revision, { body: privateBody }, "POST");
    assert.equal(response.code, 201);
    assert.ok(!JSON.stringify(response).includes(privateBody));
    assert.equal((await call(`/${ticketId}/notes`, { token: userToken })).code, 403);
    const notes = await ok(`/${ticketId}/notes`);
    assert.equal(notes.items[0].body, privateBody);
    assert.equal(notes.items[0].authorName, fixture.admin.name);
    const history = await ok(`/${ticketId}/activity`);
    assert.ok(!JSON.stringify(history).includes(privateBody));
    assert.equal(history.items[0].kind, "note_added");
    assert.ok(history.items.every((entry) => entry.at && entry.actorName === fixture.admin.name));
    const changes = new Set(history.items.map((entry) => entry.kind));
    for (const kind of ["created", "assignment_changed", "priority_changed", "status_changed", "resolved", "closed", "reopened"]) assert.ok(changes.has(kind));
    const second = await ok(`/${ticketId}/activity?limit=2&page=2`);
    assert.deepEqual(second.items.map((entry) => entry._id), history.items.slice(2, 4).map((entry) => entry._id));
    assert.ok(!JSON.stringify(await detail()).includes(privateBody));
    assert.ok(!JSON.stringify(await ok()).includes(privateBody));
  });

  await suite.test("suggests only header-linked mail and protects cross-ticket associations", async () => {
    let thread = await ok(`/${ticketId}/conversation`);
    assert.deepEqual(thread.messages.map((item) => item._id), [source.id]);
    assert.deepEqual(thread.suggestions.map((item) => item._id), [reply.id]);
    assert.ok(!JSON.stringify(thread).includes("threadingHeaders"));
    const revision = (await detail()).revision;
    for (const mail of [unrelated, forged]) assert.equal((await change("conversation", revision, { emailId: mail.id }, "POST")).code, 422);
    assert.equal((await change("conversation", revision, { emailId: reply.id }, "POST")).code, 200);
    thread = await ok(`/${ticketId}/conversation`);
    assert.deepEqual(thread.messages.map((item) => item._id), [source.id, reply.id]);
    assert.equal(thread.suggestions.length, 0);
    const attached = await create(reply.id);
    assert.equal(attached.code, 200);
    assert.equal(attached.data._id, ticketId);
    assert.equal(await fixture.countTickets({ messageIds: reply._id }), 1);
    assert.equal((await ok(`/${ticketId}/activity`)).items[0].kind, "email_linked");
  });

  await suite.test("search is literal and summary, filters, pagination and inbox still work", async () => {
    const other = await create(feedback.id);
    assert.equal(other.code, 201);
    assert.notEqual(other.data.reference, (await detail()).reference);
    const first = await ok("?limit=1&page=1");
    const second = await ok("?limit=1&page=2");
    assert.equal(first.pagination.total, 2);
    assert.notEqual(first.items[0]._id, second.items[0]._id);
    assert.equal((await ok("?search=%5BQA%5D&status=open&priority=high&category=support")).items[0]._id, ticketId);
    assert.equal((await ok(`?assignedTo=${fixture.agent.id}`)).pagination.total, 1);
    assert.equal((await ok("/summary")).activeUnassigned, 1);
    assert.equal((await ok("/assignees")).length, 2);
    assert.equal((await ok(`/${source.id}/archive`, { inbox: true, method: "PATCH", body: { isArchived: true } })).isArchived, true);
    assert.equal((await detail()).status, "open");
    await fixture.revoke();
    assert.equal((await call(`/${ticketId}/activity`)).code, 401);
    assert.equal((await call("/summary", { inbox: true })).code, 401);
  });
});
