import crypto from "node:crypto";
import http from "node:http";
import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/upwrite-test";
process.env.ACCESS_TOKEN_SECRET ??= "test-access-token-secret-minimum-24-chars";
process.env.REFRESH_TOKEN_SECRET ??= "test-refresh-token-secret-minimum-24-chars";
process.env.SENDING_EMAIL_RESEND_API_KEY ??= "re_test_sending_key";
process.env.RECEIVING_EMAIL_RESEND_API_KEY ??= "re_test_receiving_key";
process.env.SUPPORT_EMAIL_RESEND_API_KEY ??= "re_test_support_key";
process.env.EMAIL_FROM ??= "Upwrite <noreply@send.upwrite.dev>";
process.env.CLIENT_URL ??= "https://upwrite.dev";

const TEST_WEBHOOK_SECRET_RAW = Buffer.from("upwrite_test_webhook_secret_key_32b", "utf8");
const TEST_WEBHOOK_SECRET = `whsec_${TEST_WEBHOOK_SECRET_RAW.toString("base64")}`;
process.env.RESEND_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

const require = createRequire(import.meta.url);

const { parseEnv } = require("../src/config/env.ts");
const { resolveApprovedSupportSender, suggestSupportSender } = require("../src/config/email.ts");
const { createApp } = require("../src/app.ts");
const { EmailConversationModel } = require("../src/models/EmailConversation.ts");
const { InboundEmailCategory, InboundEmailModel } = require("../src/models/InboundEmail.ts");
const { InboundWebhookEventModel } = require("../src/models/InboundWebhookEvent.ts");
const { OutboundDeliveryStatus, OutboundEmailModel } = require("../src/models/OutboundEmail.ts");
const { RefreshTokenModel } = require("../src/models/RefreshToken.ts");
const { SupportTicketModel } = require("../src/models/SupportTicket.ts");
const { UserModel, UserRole } = require("../src/models/User.ts");
const { createInboundEmailIngestionService } = require("../src/services/inboundEmailIngestion.service.ts");
const { resolveOrCreateConversationForInbound } = require("../src/services/emailThreading.service.ts");
const { createSupportEmailSendingService } = require("../src/services/supportEmailSending.service.ts");
const { renderSupportEmail } = require("../src/services/supportEmailTemplate.ts");
const { signAccessToken } = require("../src/utils/tokens.ts");
const { AppError } = require("../src/utils/AppError.ts");

const ADMIN_ID = "507f1f77bcf86cd799439099";
const USER_ID = "507f1f77bcf86cd799439011";
const SESSION_ID = "507f1f77bcf86cd799439088";

const signSvixHeaders = (payload, id = `msg_${crypto.randomUUID()}`) => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto
    .createHmac("sha256", TEST_WEBHOOK_SECRET_RAW)
    .update(`${id}.${timestamp}.${payload}`)
    .digest("base64");
  return { id, timestamp, signature: `v1,${signature}` };
};

const makeQuery = (result) => ({
  select() { return this; },
  sort() { return this; },
  skip() { return this; },
  limit() { return this; },
  lean() { return Promise.resolve(result); },
  then(onFulfilled, onRejected) { return Promise.resolve(result).then(onFulfilled, onRejected); }
});

const setupTwoWayStores = () => {
  const conversations = new Map();
  const outbound = new Map();
  const inbound = new Map();
  const tickets = new Map();
  const webhookEvents = new Map();

  const orig = {
    convFindById: EmailConversationModel.findById,
    convFindOne: EmailConversationModel.findOne,
    convFind: EmailConversationModel.find,
    convCount: EmailConversationModel.countDocuments,
    convCreate: EmailConversationModel.create,
    convFindByIdAndUpdate: EmailConversationModel.findByIdAndUpdate,
    convUpdateOne: EmailConversationModel.updateOne,

    outCreate: OutboundEmailModel.create,
    outFindById: OutboundEmailModel.findById,
    outFindOne: OutboundEmailModel.findOne,
    outFind: OutboundEmailModel.find,
    outCount: OutboundEmailModel.countDocuments,
    outFindOneAndUpdate: OutboundEmailModel.findOneAndUpdate,
    outFindByIdAndUpdate: OutboundEmailModel.findByIdAndUpdate,
    outFindOneAndDelete: OutboundEmailModel.findOneAndDelete,
    outUpdateOne: OutboundEmailModel.updateOne,

    inFindById: InboundEmailModel.findById,
    inFindOne: InboundEmailModel.findOne,
    inFind: InboundEmailModel.find,
    inUpdateOne: InboundEmailModel.updateOne,

    ticketFindById: SupportTicketModel.findById,
    ticketUpdateOne: SupportTicketModel.updateOne,

    evFindOneAndUpdate: InboundWebhookEventModel.findOneAndUpdate,
    evUpdateOne: InboundWebhookEventModel.updateOne,

    userExists: UserModel.exists,
    rtExists: RefreshTokenModel.exists
  };

  const genId = () => crypto.randomBytes(12).toString("hex");

  EmailConversationModel.findById = (id) => makeQuery(conversations.get(String(id)) ?? null);
  EmailConversationModel.findOne = (filter = {}) => {
    const found = [...conversations.values()].find((c) =>
      filter.supportTicketId ? String(c.supportTicketId) === String(filter.supportTicketId) : true
    ) ?? null;
    return makeQuery(found);
  };
  EmailConversationModel.find = () => makeQuery([...conversations.values()]);
  EmailConversationModel.countDocuments = async () => conversations.size;
  EmailConversationModel.create = async (doc) => {
    const created = { _id: genId(), createdAt: new Date(), updatedAt: new Date(), ...doc };
    conversations.set(String(created._id), created);
    return { ...created };
  };
  EmailConversationModel.findByIdAndUpdate = async (id, update) => {
    const doc = conversations.get(String(id));
    if (!doc) return null;
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + v;
    }
    if (update.$addToSet?.participants?.$each) {
      doc.participants = Array.from(new Set([...(doc.participants ?? []), ...update.$addToSet.participants.$each]));
    }
    return { ...doc };
  };
  EmailConversationModel.updateOne = async (filter, update) => {
    const doc = conversations.get(String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + v;
    }
    return { modifiedCount: 1 };
  };

  OutboundEmailModel.create = async (doc) => {
    const created = { _id: genId(), sendAttempts: 0, deliveryEventsCount: 0, createdAt: new Date(), updatedAt: new Date(), ...doc };
    outbound.set(String(created._id), created);
    return { ...created };
  };
  OutboundEmailModel.findById = (id) => makeQuery(outbound.get(String(id)) ?? null);
  OutboundEmailModel.findOne = (filter = {}) => {
    const match = [...outbound.values()].find((doc) => {
      if (filter.resendEmailId && doc.resendEmailId !== filter.resendEmailId) return false;
      if (filter.$or) {
        const orHit = filter.$or.some((clause) => {
          if (clause.internetMessageId?.$in) return clause.internetMessageId.$in.includes(doc.internetMessageId);
          if (clause.localMessageId?.$in) return clause.localMessageId.$in.includes(doc.localMessageId);
          return false;
        });
        if (!orHit) return false;
      }
      if (filter.conversationId && typeof filter.conversationId === "object" && "$ne" in filter.conversationId) {
        if (doc.conversationId == filter.conversationId.$ne) return false;
      } else if (filter.conversationId && String(doc.conversationId) !== String(filter.conversationId)) {
        return false;
      }
      return true;
    }) ?? null;
    return makeQuery(match ? { ...match } : null);
  };
  OutboundEmailModel.find = (filter = {}) => {
    const list = [...outbound.values()].filter((doc) => {
      if (filter.deliveryStatus?.$ne && doc.deliveryStatus === filter.deliveryStatus.$ne) return false;
      if (typeof filter.deliveryStatus === "string" && doc.deliveryStatus !== filter.deliveryStatus) return false;
      if (filter.conversationId && typeof filter.conversationId === "object" && "$ne" in filter.conversationId) {
        if (doc.conversationId == filter.conversationId.$ne) return false;
      } else if (filter.conversationId && String(doc.conversationId) !== String(filter.conversationId)) {
        return false;
      }
      return true;
    });
    return makeQuery(list);
  };
  OutboundEmailModel.countDocuments = async (filter = {}) => {
    return [...outbound.values()].filter((doc) => {
      if (filter.deliveryStatus?.$ne && doc.deliveryStatus === filter.deliveryStatus.$ne) return false;
      if (typeof filter.deliveryStatus === "string" && doc.deliveryStatus !== filter.deliveryStatus) return false;
      return true;
    }).length;
  };
  OutboundEmailModel.findOneAndUpdate = async (filter, update) => {
    const doc = outbound.get(String(filter._id));
    if (!doc) return null;
    if (filter.deliveryStatus?.$in && !filter.deliveryStatus.$in.includes(doc.deliveryStatus)) return null;
    if (typeof filter.deliveryStatus === "string" && doc.deliveryStatus !== filter.deliveryStatus) return null;
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + v;
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
    return { ...doc };
  };
  OutboundEmailModel.findByIdAndUpdate = async (id, update) => {
    const doc = outbound.get(String(id));
    if (!doc) return null;
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
    return { ...doc };
  };
  OutboundEmailModel.findOneAndDelete = (filter) => {
    const doc = outbound.get(String(filter._id));
    if (!doc || (filter.deliveryStatus && doc.deliveryStatus !== filter.deliveryStatus)) return makeQuery(null);
    outbound.delete(String(filter._id));
    return makeQuery({ ...doc });
  };
  OutboundEmailModel.updateOne = async (filter, update) => {
    const doc = outbound.get(String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (filter.deliveryStatus && doc.deliveryStatus !== filter.deliveryStatus) return { modifiedCount: 0 };
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + v;
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
    return { modifiedCount: 1 };
  };

  InboundEmailModel.findById = (id) => makeQuery(inbound.get(String(id)) ?? null);
  InboundEmailModel.findOne = (filter = {}) => {
    const found = [...inbound.values()].find((doc) => {
      if (filter._id?.$ne && String(doc._id) === String(filter._id.$ne)) return false;
      if (filter.$or) {
        return filter.$or.some((clause) => {
          if (clause.internetMessageId?.$in) return clause.internetMessageId.$in.includes(doc.internetMessageId);
          if (clause["threadingHeaders.messageId"]?.$in) return clause["threadingHeaders.messageId"].$in.includes(doc.threadingHeaders?.messageId);
          return false;
        });
      }
      return false;
    }) ?? null;
    return makeQuery(found);
  };
  InboundEmailModel.find = () => makeQuery([...inbound.values()]);
  InboundEmailModel.updateOne = async (filter, update) => {
    const doc = inbound.get(String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (update.$set) Object.assign(doc, update.$set);
    return { modifiedCount: 1 };
  };

  SupportTicketModel.findById = (id) => makeQuery(tickets.get(String(id)) ?? null);
  SupportTicketModel.updateOne = async (filter, update) => {
    const doc = tickets.get(String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (update.$push?.messageIds) {
      doc.messageIds = [...(doc.messageIds ?? []), update.$push.messageIds];
    }
    return { modifiedCount: 1 };
  };

  InboundWebhookEventModel.findOneAndUpdate = async (filter, update) => {
    const existing = webhookEvents.get(filter.svixId);
    const next = existing ? { ...existing } : { _id: genId(), attempts: 0, ...(update.$setOnInsert ?? {}) };
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) next[k] = (next[k] ?? 0) + v;
    }
    webhookEvents.set(filter.svixId, next);
    return { ...next };
  };
  InboundWebhookEventModel.updateOne = async (filter, update) => {
    const doc = [...webhookEvents.values()].find((w) => String(w._id) === String(filter._id));
    if (!doc) return { modifiedCount: 0 };
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
    return { modifiedCount: 1 };
  };

  UserModel.exists = async (filter) => (String(filter._id) === ADMIN_ID ? { _id: ADMIN_ID } : null);
  RefreshTokenModel.exists = async (filter) => (String(filter._id) === SESSION_ID ? { _id: SESSION_ID } : null);

  return {
    conversations,
    outbound,
    inbound,
    tickets,
    webhookEvents,
    restore() {
      EmailConversationModel.findById = orig.convFindById;
      EmailConversationModel.findOne = orig.convFindOne;
      EmailConversationModel.find = orig.convFind;
      EmailConversationModel.countDocuments = orig.convCount;
      EmailConversationModel.create = orig.convCreate;
      EmailConversationModel.findByIdAndUpdate = orig.convFindByIdAndUpdate;
      EmailConversationModel.updateOne = orig.convUpdateOne;

      OutboundEmailModel.create = orig.outCreate;
      OutboundEmailModel.findById = orig.outFindById;
      OutboundEmailModel.findOne = orig.outFindOne;
      OutboundEmailModel.find = orig.outFind;
      OutboundEmailModel.countDocuments = orig.outCount;
      OutboundEmailModel.findOneAndUpdate = orig.outFindOneAndUpdate;
      OutboundEmailModel.findByIdAndUpdate = orig.outFindByIdAndUpdate;
      OutboundEmailModel.findOneAndDelete = orig.outFindOneAndDelete;
      OutboundEmailModel.updateOne = orig.outUpdateOne;

      InboundEmailModel.findById = orig.inFindById;
      InboundEmailModel.findOne = orig.inFindOne;
      InboundEmailModel.find = orig.inFind;
      InboundEmailModel.updateOne = orig.inUpdateOne;

      SupportTicketModel.findById = orig.ticketFindById;
      SupportTicketModel.updateOne = orig.ticketUpdateOne;

      InboundWebhookEventModel.findOneAndUpdate = orig.evFindOneAndUpdate;
      InboundWebhookEventModel.updateOne = orig.evUpdateOne;

      UserModel.exists = orig.userExists;
      RefreshTokenModel.exists = orig.rtExists;
    }
  };
};

test("env validation allows optional SUPPORT_EMAIL_RESEND_API_KEY and enforces sender allowlist", () => {
  const parsed = parseEnv({
    MONGO_URI: "mongodb://127.0.0.1:27017/upwrite-test",
    ACCESS_TOKEN_SECRET: "test-access-token-secret-minimum-24-chars",
    REFRESH_TOKEN_SECRET: "test-refresh-token-secret-minimum-24-chars"
  });
  assert.equal(parsed.data.SUPPORT_EMAIL_RESEND_API_KEY, undefined);

  assert.equal(resolveApprovedSupportSender("support@upwrite.dev")?.formatted, "Upwrite Support <support@upwrite.dev>");
  assert.equal(resolveApprovedSupportSender("spoof@gmail.com"), null);
  assert.equal(resolveApprovedSupportSender("noreply@send.upwrite.dev"), null);
  assert.equal(suggestSupportSender({ category: "bug_reports" }).email, "bugs@upwrite.dev");
});

test("support template sanitizes unsafe HTML, strips header control chars, and generates plain text", () => {
  const rendered = renderSupportEmail({
    senderName: "Upwrite Support",
    senderEmail: "support@upwrite.dev",
    subject: "Hello\r\nBcc: evil@attacker.com",
    htmlBody: `<p>Hi <strong>Reader</strong></p><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://upwrite.dev/help">help</a>`
  });

  assert.equal(rendered.subject.includes("\r"), false);
  assert.equal(rendered.subject.includes("\n"), false);
  assert.equal(rendered.html.includes("<script"), false);
  assert.equal(rendered.html.includes("javascript:"), false);
  assert.equal(rendered.html.includes("https://upwrite.dev/help"), true);
  assert.equal(rendered.text.includes("Hi Reader"), true);
});

test("compose, reply without ticket, reply with ticket, drafts, header injection, and concurrency protection", async () => {
  const stores = setupTwoWayStores();
  const sentCalls = [];
  const service = createSupportEmailSendingService({
    getClient: () => ({
      emails: {
        send: async (payload, opts) => {
          sentCalls.push({ payload, opts });
          return { data: { id: `re_sup_${sentCalls.length}` }, error: null };
        }
      }
    }),
    sleep: async () => {}
  });

  try {
    // 1. Invalid sender rejected
    await assert.rejects(
      () => service.composeAndSend({
        adminUserId: ADMIN_ID,
        from: "evil@attacker.com",
        to: ["reader@example.com"],
        subject: "Hi",
        textBody: "Hello"
      }),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // 2. Header injection rejected
    await assert.rejects(
      () => service.composeAndSend({
        adminUserId: ADMIN_ID,
        from: "support@upwrite.dev",
        to: ["reader@example.com\r\nBcc: evil@attacker.com"],
        subject: "Hi",
        textBody: "Hello"
      }),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // 3. Draft save -> update -> discard
    const draft = await service.saveDraft({
      adminUserId: ADMIN_ID,
      from: "support@upwrite.dev",
      to: ["reader@example.com"],
      subject: "Draft subject",
      textBody: "Draft body"
    });
    assert.equal(draft.deliveryStatus, OutboundDeliveryStatus.DRAFT);
    const discarded = await service.discardDraft(String(draft._id));
    assert.equal(discarded.deleted, true);

    // 4. Successful compose
    const composed = await service.composeAndSend({
      adminUserId: ADMIN_ID,
      from: "hello@upwrite.dev",
      to: ["reader@example.com"],
      subject: "Welcome to Upwrite",
      htmlBody: "<p>Glad to have you here.</p>"
    });
    assert.equal(composed.deliveryStatus, OutboundDeliveryStatus.ACCEPTED);
    assert.equal(composed.resendEmailId, "re_sup_1");
    assert.ok(composed.internetMessageId?.startsWith("<uw-"));
    assert.ok(composed.idempotencyKey?.startsWith("support-send:"));

    // 5. Reply without ticket
    const inboundId = "507f1f77bcf86cd799439021";
    stores.inbound.set(inboundId, {
      _id: inboundId,
      fromEmail: "user@example.com",
      fromName: "User",
      to: ["bugs@upwrite.dev"],
      matchedRecipients: ["bugs@upwrite.dev"],
      category: InboundEmailCategory.BUG_REPORTS,
      subject: "Export issue",
      internetMessageId: "<orig-1@mail.example.com>",
      threadingHeaders: { messageId: "<orig-1@mail.example.com>", references: [] }
    });

    const replyNoTicket = await service.replyToEmail({
      adminUserId: ADMIN_ID,
      inboundEmailId: inboundId,
      textBody: "We are looking into your export issue."
    });
    assert.equal(replyNoTicket.fromAddress, "bugs@upwrite.dev");
    assert.equal(replyNoTicket.subject, "Re: Export issue");
    assert.equal(replyNoTicket.inReplyTo, "<orig-1@mail.example.com>");

    // 6. Reply with ticket (must NOT include private notes)
    const ticketId = "507f1f77bcf86cd799439031";
    stores.tickets.set(ticketId, {
      _id: ticketId,
      reference: "UW-AB12-CD34",
      subject: "Export issue",
      originalEmail: inboundId,
      contactEmail: "user@example.com",
      category: InboundEmailCategory.BUG_REPORTS,
      notes: [{ body: "INTERNAL SECRET NOTE" }]
    });

    const replyWithTicket = await service.replyToEmail({
      adminUserId: ADMIN_ID,
      supportTicketId: ticketId,
      textBody: "Update on your ticket."
    });
    assert.equal(String(replyWithTicket.supportTicketId), ticketId);
    assert.equal(sentCalls.at(-1).payload.html.includes("INTERNAL SECRET NOTE"), false);
  } finally {
    stores.restore();
  }
});

test("threading associates valid replies, rejects spoofed references, and handles delivery webhooks", async () => {
  const stores = setupTwoWayStores();
  try {
    const conv = await EmailConversationModel.create({
      subject: "Account help",
      normalizedSubject: "account help",
      primaryContactEmail: "alice@example.com",
      participants: ["alice@example.com", "support@upwrite.dev"],
      category: InboundEmailCategory.SUPPORT
    });

    const out = await OutboundEmailModel.create({
      localMessageId: "local-1",
      internetMessageId: "<uw-reply-1@upwrite.dev>",
      resendEmailId: "re_track_1",
      conversationId: conv._id,
      fromAddress: "support@upwrite.dev",
      fromName: "Upwrite Support",
      to: ["alice@example.com"],
      subject: "Re: Account help",
      textBody: "How can we help?",
      sentByAdmin: ADMIN_ID,
      deliveryStatus: OutboundDeliveryStatus.ACCEPTED
    });

    // 1. Legitimate reply from alice@example.com referencing <uw-reply-1@upwrite.dev>
    const legitimate = await resolveOrCreateConversationForInbound({
      inboundEmailId: "507f1f77bcf86cd799439041",
      fromEmail: "alice@example.com",
      to: ["support@upwrite.dev"],
      cc: [],
      replyTo: [],
      matchedRecipients: ["support@upwrite.dev"],
      category: InboundEmailCategory.SUPPORT,
      subject: "Re: Account help",
      snippet: "Thanks!",
      receivedAt: new Date(),
      inReplyTo: "<uw-reply-1@upwrite.dev>",
      references: ["<uw-reply-1@upwrite.dev>"]
    });
    assert.equal(String(legitimate.conversationId), String(conv._id));
    assert.equal(legitimate.matchedByThreading, true);

    // 2. Spoofed References from unrelated attacker@evil.com must NOT join Alice's conversation
    const spoofed = await resolveOrCreateConversationForInbound({
      inboundEmailId: "507f1f77bcf86cd799439042",
      fromEmail: "attacker@evil.com",
      to: ["support@upwrite.dev"],
      cc: [],
      replyTo: [],
      matchedRecipients: ["support@upwrite.dev"],
      category: InboundEmailCategory.SUPPORT,
      subject: "Re: Account help",
      snippet: "Trying to hijack",
      receivedAt: new Date(),
      inReplyTo: "<uw-reply-1@upwrite.dev>",
      references: ["<uw-reply-1@upwrite.dev>"]
    });
    assert.notEqual(String(spoofed.conversationId), String(conv._id));
    assert.equal(spoofed.matchedByThreading, false);

    // 3. Delivery webhooks: delivered -> older sent event must NOT downgrade status
    const ingestion = createInboundEmailIngestionService();
    const deliveredPayload = JSON.stringify({
      type: "email.delivered",
      created_at: "2026-12-28T12:05:00.000Z",
      data: { email_id: "re_track_1", message_id: "<uw-reply-1@upwrite.dev>", created_at: "2026-12-28T12:05:00.000Z" }
    });
    await ingestion.ingestWebhook({ rawBody: deliveredPayload, headers: signSvixHeaders(deliveredPayload, "msg_del_1") });
    assert.equal(stores.outbound.get(String(out._id)).deliveryStatus, OutboundDeliveryStatus.DELIVERED);

    const staleSentPayload = JSON.stringify({
      type: "email.sent",
      created_at: "2026-12-28T12:01:00.000Z",
      data: { email_id: "re_track_1", created_at: "2026-12-28T12:01:00.000Z" }
    });
    await ingestion.ingestWebhook({ rawBody: staleSentPayload, headers: signSvixHeaders(staleSentPayload, "msg_sent_old") });
    assert.equal(stores.outbound.get(String(out._id)).deliveryStatus, OutboundDeliveryStatus.DELIVERED);
  } finally {
    stores.restore();
  }
});

test("provider timeout marks uncertain_delivery and HTTP endpoints enforce admin RBAC", async () => {
  const stores = setupTwoWayStores();
  const timeoutService = createSupportEmailSendingService({
    getClient: () => ({
      emails: { send: () => new Promise(() => {}) }
    }),
    timeoutMs: 20,
    maxRetries: 1,
    sleep: async () => {}
  });

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    await assert.rejects(
      () => timeoutService.composeAndSend({
        adminUserId: ADMIN_ID,
        from: "support@upwrite.dev",
        to: ["reader@example.com"],
        subject: "Timeout test",
        textBody: "Body"
      }),
      (err) => err instanceof AppError && err.statusCode === 502
    );
    const saved = [...stores.outbound.values()][0];
    assert.equal(saved.deliveryStatus, OutboundDeliveryStatus.UNCERTAIN_DELIVERY);

    // Unauthenticated compose -> 401
    const unauth = await fetch(`${baseUrl}/api/v1/admin/communications/compose`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: "support@upwrite.dev", to: ["a@b.com"], subject: "x", textBody: "y" })
    });
    assert.equal(unauth.status, 401);

    // Non-admin user -> 403
    const userToken = signAccessToken({ sub: USER_ID, role: UserRole.USER, emailVerified: true, sessionId: SESSION_ID });
    const forbidden = await fetch(`${baseUrl}/api/v1/admin/communications/senders`, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    assert.equal(forbidden.status, 403);

    // Authorized admin -> 200 with Cache-Control: no-store, private
    const adminToken = signAccessToken({ sub: ADMIN_ID, role: UserRole.ADMIN, emailVerified: true, sessionId: SESSION_ID });
    const ok = await fetch(`${baseUrl}/api/v1/admin/communications/senders`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("cache-control"), "no-store, private");
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    stores.restore();
  }
});

test("in-app submissions persist without ADMIN_EMAIL, deduplicate, and integrate with Studio & SupportTickets", async () => {
  const { ContactEmailStatus, ContactSubmissionModel, ContactSubmissionType } = require("../src/models/ContactSubmission.ts");
  const { emailConfig } = require("../src/config/email.ts");
  const { emailService } = require("../src/services/email.service.ts");
  const { contactService } = require("../src/services/contact.service.ts");
  const { adminSubmissionsService } = require("../src/services/adminSubmissions.service.ts");

  const submissions = new Map();
  const tickets = new Map();
  const origAdminEmail = emailConfig.adminEmail;
  const origConfirm = emailService.sendContactConfirmation;
  const origAdminSend = emailService.sendContactAdminNotification;
  const origSubFindOne = ContactSubmissionModel.findOne;
  const origSubCreate = ContactSubmissionModel.create;
  const origSubFindById = ContactSubmissionModel.findById;
  const origSubFindByIdAndUpdate = ContactSubmissionModel.findByIdAndUpdate;
  const origSubUpdateOne = ContactSubmissionModel.updateOne;
  const origTicketFindOne = SupportTicketModel.findOne;
  const origTicketCreate = SupportTicketModel.create;

  let confirmCount = 0;
  let adminSendCount = 0;

  try {
    emailConfig.adminEmail = undefined;
    emailService.sendContactConfirmation = async () => {
      confirmCount += 1;
      return { id: "re_confirm_1", accepted: true, attempts: 1, category: "contact_confirmation" };
    };
    emailService.sendContactAdminNotification = async () => {
      adminSendCount += 1;
      return { id: "re_admin_1", accepted: true, attempts: 1, category: "contact_admin" };
    };

    ContactSubmissionModel.findOne = (filter = {}) => {
      if (filter._id) return makeQuery(submissions.get(String(filter._id)) ?? null);
      const hit = [...submissions.values()].find(
        (s) => s.type === filter.type && s.email === filter.email && s.message === filter.message
      ) ?? null;
      return makeQuery(hit);
    };
    ContactSubmissionModel.create = async (doc) => {
      const created = {
        _id: crypto.randomBytes(12).toString("hex"),
        status: "open",
        priority: "medium",
        source: "in_app_feedback",
        isRead: false,
        isArchived: false,
        emailDelivery: {},
        createdAt: new Date(),
        ...doc
      };
      submissions.set(String(created._id), created);
      return created;
    };
    ContactSubmissionModel.findById = (id) => makeQuery(submissions.get(String(id)) ?? null);
    ContactSubmissionModel.findByIdAndUpdate = async (id, update) => {
      const doc = submissions.get(String(id));
      if (!doc) return null;
      if (update.$set) {
        for (const [k, v] of Object.entries(update.$set)) {
          if (k.startsWith("emailDelivery.")) {
            doc.emailDelivery[k.split(".")[1]] = v;
          } else {
            doc[k] = v;
          }
        }
      }
      return doc;
    };
    ContactSubmissionModel.updateOne = async (filter, update) => {
      const doc = submissions.get(String(filter._id));
      if (!doc) return { modifiedCount: 0 };
      if (update.$set) Object.assign(doc, update.$set);
      return { modifiedCount: 1 };
    };

    SupportTicketModel.findOne = () => makeQuery(null);
    SupportTicketModel.create = async (doc) => {
      const created = { _id: crypto.randomBytes(12).toString("hex"), ...doc, toObject() { return { ...this }; } };
      tickets.set(String(created._id), created);
      return created;
    };

    const res1 = await contactService.createSubmission(
      {
        type: ContactSubmissionType.BUG_REPORT,
        name: "Reader",
        email: "reader@example.com",
        title: "Editor cursor jump",
        message: "Cursor jumps when pasting markdown into the editor."
      },
      undefined,
      {}
    );

    assert.equal(confirmCount, 1);
    assert.equal(adminSendCount, 0);
    assert.equal(res1.emailDelivery.confirmationStatus, ContactEmailStatus.SENT);
    assert.equal(res1.emailDelivery.adminNotificationStatus, ContactEmailStatus.SKIPPED);

    // Duplicate submission within 2 minutes returns existing record without resending emails
    const res2 = await contactService.createSubmission(
      {
        type: ContactSubmissionType.BUG_REPORT,
        email: "reader@example.com",
        message: "Cursor jumps when pasting markdown into the editor."
      },
      undefined,
      {}
    );
    assert.equal(res2.id, res1.id);
    assert.equal(confirmCount, 1);

    // Create SupportTicket from in-app submission without fabricating InboundEmail
    const ticket = await adminSubmissionsService.createTicketFromSubmission(res1.id, ADMIN_ID);
    assert.equal(ticket.originalEmail, null);
    assert.equal(String(ticket.sourceSubmission), res1.id);
    assert.equal(ticket.category, InboundEmailCategory.BUG_REPORTS);
  } finally {
    emailConfig.adminEmail = origAdminEmail;
    emailService.sendContactConfirmation = origConfirm;
    emailService.sendContactAdminNotification = origAdminSend;
    ContactSubmissionModel.findOne = origSubFindOne;
    ContactSubmissionModel.create = origSubCreate;
    ContactSubmissionModel.findById = origSubFindById;
    ContactSubmissionModel.findByIdAndUpdate = origSubFindByIdAndUpdate;
    ContactSubmissionModel.updateOne = origSubUpdateOne;
    SupportTicketModel.findOne = origTicketFindOne;
    SupportTicketModel.create = origTicketCreate;
  }
});
