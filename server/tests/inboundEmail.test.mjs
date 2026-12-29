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
process.env.EMAIL_FROM ??= "Upwrite <noreply@send.upwrite.dev>";
process.env.CLIENT_URL ??= "https://upwrite.dev";

const TEST_WEBHOOK_SECRET_RAW = Buffer.from("upwrite_test_webhook_secret_key_32b", "utf8");
const TEST_WEBHOOK_SECRET = `whsec_${TEST_WEBHOOK_SECRET_RAW.toString("base64")}`;
process.env.RESEND_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

const require = createRequire(import.meta.url);

const { parseEnv } = require("../src/config/env.ts");
const { createApp } = require("../src/app.ts");
const {
  InboundEmailCategory,
  InboundEmailModel,
  InboundEmailSource,
  InboundProcessingStatus
} = require("../src/models/InboundEmail.ts");
const { InboundWebhookEventModel, WebhookEventStatus } = require("../src/models/InboundWebhookEvent.ts");
const { UserModel, UserRole } = require("../src/models/User.ts");
const { RefreshTokenModel } = require("../src/models/RefreshToken.ts");
const { updateProfileSchema } = require("../src/validations/user.validation.ts");
const { createInboundEmailReceivingService } = require("../src/services/inboundEmailReceiving.service.ts");
const {
  createInboundEmailIngestionService,
  inboundEmailIngestionService
} = require("../src/services/inboundEmailIngestion.service.ts");
const {
  categorizeInboundRecipients,
  maskEmailForLog,
  sanitizeInboundAttachments,
  sanitizeInboundHtml
} = require("../src/services/inboundEmailSecurity.service.ts");
const { adminInboundEmailsService } = require("../src/services/adminInboundEmails.service.ts");
const { registerSchema } = require("../src/validations/auth.validation.ts");
const { signAccessToken } = require("../src/utils/tokens.ts");
const { AppError } = require("../src/utils/AppError.ts");

const ADMIN_ID = "507f1f77bcf86cd799439099";
const USER_ID = "507f1f77bcf86cd799439011";

const signSvixHeaders = (payload, { id = `msg_${crypto.randomUUID()}`, timestampSec = Math.floor(Date.now() / 1000) } = {}) => {
  const timestamp = String(timestampSec);
  const toSign = `${id}.${timestamp}.${payload}`;
  const signature = crypto
    .createHmac("sha256", TEST_WEBHOOK_SECRET_RAW)
    .update(toSign)
    .digest("base64");
  return {
    id,
    timestamp,
    signature: `v1,${signature}`
  };
};

const startTestServer = async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
  };
};

const setupInMemoryStores = () => {
  const emails = new Map();
  const webhookEvents = new Map();

  const origEmailFindOne = InboundEmailModel.findOne;
  const origEmailFindById = InboundEmailModel.findById;
  const origEmailFind = InboundEmailModel.find;
  const origEmailCountDocuments = InboundEmailModel.countDocuments;
  const origEmailAggregate = InboundEmailModel.aggregate;
  const origEmailFindOneAndUpdate = InboundEmailModel.findOneAndUpdate;
  const origEmailFindByIdAndUpdate = InboundEmailModel.findByIdAndUpdate;
  const origEmailUpdateOne = InboundEmailModel.updateOne;

  const origEventFindOne = InboundWebhookEventModel.findOne;
  const origEventFindOneAndUpdate = InboundWebhookEventModel.findOneAndUpdate;
  const origEventCreate = InboundWebhookEventModel.create;
  const origEventUpdateOne = InboundWebhookEventModel.updateOne;

  const makeQuery = (result) => ({
    select() {
      return this;
    },
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    lean() {
      return Promise.resolve(result);
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    }
  });

  InboundEmailModel.findOne = (filter) => {
    const doc = emails.get(filter.resendEmailId) ?? null;
    return makeQuery(doc ? { ...doc } : null);
  };

  InboundEmailModel.findById = (id) => {
    const found = [...emails.values()].find((item) => String(item._id) === String(id)) ?? null;
    return makeQuery(found ? { ...found } : null);
  };

  InboundEmailModel.find = (filter = {}) => {
    const list = [...emails.values()].filter((item) => {
      if (filter.category && item.category !== filter.category) return false;
      if (typeof filter.isRead === "boolean" && Boolean(item.isRead) !== filter.isRead) return false;
      if (typeof filter.isArchived === "boolean" && Boolean(item.isArchived) !== filter.isArchived) return false;
      return true;
    });
    return makeQuery(list.map((d) => ({ ...d })));
  };

  InboundEmailModel.countDocuments = async (filter = {}) => {
    return [...emails.values()].filter((item) => {
      if (filter.category && item.category !== filter.category) return false;
      if (typeof filter.isRead === "boolean" && Boolean(item.isRead) !== filter.isRead) return false;
      if (typeof filter.isArchived === "boolean" && Boolean(item.isArchived) !== filter.isArchived) return false;
      return true;
    }).length;
  };

  InboundEmailModel.aggregate = async () => {
    const docs = [...emails.values()];
    const byCategoryMap = new Map();
    let total = 0;
    let unread = 0;
    let archived = 0;
    let failedProcessing = 0;
    for (const d of docs) {
      if (d.isArchived) {
        archived += 1;
      } else {
        total += 1;
        if (!d.isRead) unread += 1;
        byCategoryMap.set(d.category, (byCategoryMap.get(d.category) ?? 0) + 1);
      }
      if (d.processingStatus === InboundProcessingStatus.FAILED) {
        failedProcessing += 1;
      }
    }
    return [
      {
        totals: [{ total, unread, archived, failedProcessing }],
        byCategory: [...byCategoryMap.entries()].map(([k, count]) => ({ _id: k, count }))
      }
    ];
  };

  InboundEmailModel.findOneAndUpdate = async (filter, update, _opts) => {
    const key = filter.resendEmailId;
    const existing = emails.get(key);
    const next = existing
      ? { ...existing }
      : {
          _id: crypto.randomBytes(12).toString("hex"),
          isRead: false,
          isArchived: false,
          processingAttempts: 0,
          createdAt: new Date(),
          ...(update.$setOnInsert ?? {})
        };
    if (update.$set) {
      Object.assign(next, update.$set);
    }
    if (update.$inc) {
      for (const [field, val] of Object.entries(update.$inc)) {
        next[field] = (next[field] ?? 0) + val;
      }
    }
    if (update.$unset) {
      for (const field of Object.keys(update.$unset)) {
        delete next[field];
      }
    }
    next.updatedAt = new Date();
    emails.set(key, next);
    return { ...next };
  };

  InboundEmailModel.findByIdAndUpdate = (id, update) => {
    const existing = [...emails.values()].find((item) => String(item._id) === String(id));
    if (!existing) return makeQuery(null);
    const next = { ...existing };
    if (update.$set) Object.assign(next, update.$set);
    if (update.$unset) {
      for (const field of Object.keys(update.$unset)) delete next[field];
    }
    emails.set(next.resendEmailId, next);
    return makeQuery({ ...next });
  };

  InboundEmailModel.updateOne = async (filter, update) => {
    const existing = emails.get(filter.resendEmailId);
    if (!existing) return { modifiedCount: 0 };
    if (update.$set) Object.assign(existing, update.$set);
    return { modifiedCount: 1 };
  };

  InboundWebhookEventModel.findOne = (filter) => {
    const doc = webhookEvents.get(filter.svixId) ?? null;
    return makeQuery(doc ? { ...doc } : null);
  };

  InboundWebhookEventModel.findOneAndUpdate = async (filter, update) => {
    const key = filter.svixId;
    const existing = webhookEvents.get(key);
    const next = existing
      ? { ...existing }
      : {
          _id: crypto.randomBytes(12).toString("hex"),
          attempts: 0,
          ...(update.$setOnInsert ?? {})
        };
    if (update.$set) Object.assign(next, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) next[k] = (next[k] ?? 0) + v;
    }
    webhookEvents.set(key, next);
    return { ...next };
  };

  InboundWebhookEventModel.create = async (doc) => {
    if (webhookEvents.has(doc.svixId)) {
      const err = new Error("E11000 duplicate key error");
      err.code = 11000;
      throw err;
    }
    const created = { _id: crypto.randomBytes(12).toString("hex"), attempts: 1, ...doc };
    webhookEvents.set(doc.svixId, created);
    return created;
  };

  InboundWebhookEventModel.updateOne = async (filter, update) => {
    const doc = filter._id
      ? [...webhookEvents.values()].find((item) => String(item._id) === String(filter._id))
      : webhookEvents.get(filter.svixId);
    if (!doc) return { modifiedCount: 0 };
    if (update.$set) Object.assign(doc, update.$set);
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + v;
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete doc[k];
    }
    return { modifiedCount: 1 };
  };

  return {
    emails,
    webhookEvents,
    restore() {
      InboundEmailModel.findOne = origEmailFindOne;
      InboundEmailModel.findById = origEmailFindById;
      InboundEmailModel.find = origEmailFind;
      InboundEmailModel.countDocuments = origEmailCountDocuments;
      InboundEmailModel.aggregate = origEmailAggregate;
      InboundEmailModel.findOneAndUpdate = origEmailFindOneAndUpdate;
      InboundEmailModel.findByIdAndUpdate = origEmailFindByIdAndUpdate;
      InboundEmailModel.updateOne = origEmailUpdateOne;

      InboundWebhookEventModel.findOne = origEventFindOne;
      InboundWebhookEventModel.findOneAndUpdate = origEventFindOneAndUpdate;
      InboundWebhookEventModel.create = origEventCreate;
      InboundWebhookEventModel.updateOne = origEventUpdateOne;
    }
  };
};

test("env validation allows optional inbound secrets without breaking startup", () => {
  const parsed = parseEnv({
    MONGO_URI: "mongodb://127.0.0.1:27017/upwrite-test",
    ACCESS_TOKEN_SECRET: "test-access-token-secret-minimum-24-chars",
    REFRESH_TOKEN_SECRET: "test-refresh-token-secret-minimum-24-chars"
  });
  assert.equal(parsed.RECEIVING_EMAIL_RESEND_API_KEY, undefined);
  assert.equal(parsed.RESEND_WEBHOOK_SECRET, undefined);
});

test("recipient categorization allowlist, priority, and unknown recipient handling", () => {
  const unknown = categorizeInboundRecipients({ to: ["random@upwrite.dev"] });
  assert.equal(unknown.category, InboundEmailCategory.UNCLASSIFIED);
  assert.equal(unknown.isUnknownRecipient, true);
  assert.deepEqual(unknown.matchedRecipients, []);

  const multi = categorizeInboundRecipients({
    to: ["hello@upwrite.dev", "bugs@upwrite.dev", "other@example.com"]
  });
  assert.equal(multi.category, InboundEmailCategory.BUG_REPORTS);
  assert.equal(multi.isUnknownRecipient, false);
  assert.deepEqual(multi.matchedRecipients, ["hello@upwrite.dev", "bugs@upwrite.dev"]);
});

test("email content security strips XSS, unsafe links, remote tracking pixels, and flags unsafe attachments", () => {
  const dirtyHtml = `
    <div>
      <p>Hello <strong>Upwrite</strong></p>
      <script>alert('xss')</script>
      <img src="https://tracker.evil.com/pixel.png" width="1" height="1" onerror="fetch('/steal')" />
      <a href="javascript:alert(1)" onclick="steal()">Click</a>
      <a href="https://upwrite.dev/docs">Safe Link</a>
    </div>
  `;
  const cleanHtml = sanitizeInboundHtml(dirtyHtml);
  assert.equal(cleanHtml.includes("<script"), false);
  assert.equal(cleanHtml.includes("onerror"), false);
  assert.equal(cleanHtml.includes("javascript:"), false);
  assert.equal(cleanHtml.includes("tracker.evil.com"), false);
  assert.equal(cleanHtml.includes("https://upwrite.dev/docs"), true);

  const sanitizedAttachments = sanitizeInboundAttachments(
    [
      { id: "att_1", filename: "../../payload.exe", content_type: "application/x-msdownload", content_disposition: "attachment", content_id: null },
      { id: "att_2", filename: "phish.html", content_type: "text/html", content_disposition: "attachment", content_id: null },
      { id: "att_3", filename: "huge.pdf", content_type: "application/pdf", content_disposition: "attachment", content_id: null },
      { id: "att_4", filename: "screenshot.png", content_type: "image/png", content_disposition: "attachment", content_id: null }
    ],
    [
      { id: "att_1", filename: "../../payload.exe", size: 1200, content_type: "application/x-msdownload", content_disposition: "attachment", content_id: null, download_url: "https://signed.example.com/1", expires_at: "2026-12-30T00:00:00Z" },
      { id: "att_2", filename: "phish.html", size: 500, content_type: "text/html", content_disposition: "attachment", content_id: null, download_url: "https://signed.example.com/2", expires_at: "2026-12-30T00:00:00Z" },
      { id: "att_3", filename: "huge.pdf", size: 30 * 1024 * 1024, content_type: "application/pdf", content_disposition: "attachment", content_id: null, download_url: "https://signed.example.com/3", expires_at: "2026-12-30T00:00:00Z" },
      { id: "att_4", filename: "screenshot.png", size: 4096, content_type: "image/png", content_disposition: "attachment", content_id: null, download_url: "https://signed.example.com/4", expires_at: "2026-12-30T00:00:00Z" }
    ]
  );

  assert.equal(sanitizedAttachments[0].allowedForPreview, false);
  assert.equal(sanitizedAttachments[0].safeFilename.includes(".."), false);
  assert.equal(sanitizedAttachments[1].allowedForPreview, false);
  assert.equal(sanitizedAttachments[2].allowedForPreview, false);
  assert.equal(sanitizedAttachments[3].allowedForPreview, true);
  assert.equal("download_url" in sanitizedAttachments[3], false);
  assert.equal(maskEmailForLog("vishesh@example.com"), "vi***@example.com");
});

test("webhook signature verification, malformed/stale rejection, missing secret fail-closed, and valid ingestion", async () => {
  const store = setupInMemoryStores();
  const sampleEmailId = "re_inbound_001";
  const mockReceiving = {
    getReceivedEmail: async (id) => ({
      object: "email",
      id,
      to: ["support@upwrite.dev"],
      from: "Alice Reader <alice@example.com>",
      created_at: "2026-12-28T10:00:00.000Z",
      subject: "Need help with highlights",
      html: "<p>Hello team</p><script>alert(1)</script>",
      text: "Hello team",
      headers: { "message-id": "<abc@mail.example.com>" },
      bcc: [],
      cc: [],
      reply_to: ["alice@example.com"],
      message_id: "<abc@mail.example.com>",
      attachments: [],
      received_for: ["support@upwrite.dev"]
    }),
    listReceivedAttachments: async () => ({ object: "list", data: [], has_more: false })
  };

  const service = createInboundEmailIngestionService({
    receivingService: mockReceiving,
    resolveConversation: async () => ({ conversationId: "507f1f77bcf86cd799439099", matchedByThreading: false })
  });

  try {
    const payload = JSON.stringify({
      type: "email.received",
      created_at: "2026-12-28T10:00:00.000Z",
      data: { email_id: sampleEmailId }
    });

    // Missing headers -> 400
    await assert.rejects(
      () => service.ingestWebhook({ rawBody: payload, headers: { id: "msg_1" } }),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // Invalid signature -> 401
    const badHeaders = signSvixHeaders(payload);
    badHeaders.signature = "v1,invalidsignature==";
    await assert.rejects(
      () => service.ingestWebhook({ rawBody: payload, headers: badHeaders }),
      (err) => err instanceof AppError && err.statusCode === 401
    );

    // Altered body -> 401
    const validHeaders = signSvixHeaders(payload);
    await assert.rejects(
      () => service.ingestWebhook({ rawBody: payload.replace(sampleEmailId, "tampered"), headers: validHeaders }),
      (err) => err instanceof AppError && err.statusCode === 401
    );

    // Stale timestamp (>10 minutes old) -> 401
    const staleHeaders = signSvixHeaders(payload, {
      timestampSec: Math.floor(Date.now() / 1000) - 900
    });
    await assert.rejects(
      () => service.ingestWebhook({ rawBody: payload, headers: staleHeaders }),
      (err) => err instanceof AppError && err.statusCode === 401
    );

    // Missing webhook secret -> 503 fail closed
    const unconfiguredService = createInboundEmailIngestionService({
      receivingService: mockReceiving,
      getWebhookSecret: () => undefined
    });
    await assert.rejects(
      () => unconfiguredService.ingestWebhook({ rawBody: payload, headers: validHeaders }),
      (err) => err instanceof AppError && err.statusCode === 503
    );

    // Unsupported event -> ignored safely
    const unsupportedPayload = JSON.stringify({ type: "email.opened", data: { email_id: sampleEmailId } });
    const unsupportedRes = await service.ingestWebhook({
      rawBody: unsupportedPayload,
      headers: signSvixHeaders(unsupportedPayload)
    });
    assert.equal(unsupportedRes.accepted, true);
    assert.equal(unsupportedRes.ignored, true);

    // Valid signed webhook -> processed & stored
    const firstHeaders = signSvixHeaders(payload, { id: "msg_valid_1" });
    const res = await service.ingestWebhook({ rawBody: payload, headers: firstHeaders });
    assert.equal(res.accepted, true);
    assert.equal(res.duplicate, false);
    assert.equal(store.emails.get(sampleEmailId)?.category, InboundEmailCategory.SUPPORT);
    assert.equal(store.emails.get(sampleEmailId)?.sanitizedHtml.includes("<script"), false);

    // Duplicate webhook (same svix-id) -> duplicate: true
    const dupRes = await service.ingestWebhook({ rawBody: payload, headers: firstHeaders });
    assert.equal(dupRes.accepted, true);
    assert.equal(dupRes.duplicate, true);

    // Replay with new svix-id for already processed email -> duplicate: true
    const replayRes = await service.ingestWebhook({
      rawBody: payload,
      headers: signSvixHeaders(payload, { id: "msg_valid_2" })
    });
    assert.equal(replayRes.accepted, true);
    assert.equal(replayRes.duplicate, true);
  } finally {
    store.restore();
  }
});

test("concurrent ingestion, provider timeout, and DB failure + retry recovery", async () => {
  const store = setupInMemoryStores();
  let getCalls = 0;

  try {
    // 1. Concurrent ingestion of same svix-id
    const concurrentService = createInboundEmailIngestionService({
      receivingService: {
        getReceivedEmail: async (id) => {
          getCalls += 1;
          await new Promise((r) => setTimeout(r, 15));
          return {
            object: "email",
            id,
            to: ["feedback@upwrite.dev"],
            from: "user@example.com",
            created_at: "2026-12-28T10:00:00.000Z",
            subject: "Great app",
            html: "<p>Love it</p>",
            text: "Love it",
            headers: {},
            bcc: [],
            cc: [],
            reply_to: [],
            message_id: "<m1@example.com>",
            attachments: []
          };
        },
        listReceivedAttachments: async () => ({ object: "list", data: [], has_more: false })
      },
      resolveConversation: async () => ({ conversationId: "507f1f77bcf86cd799439099", matchedByThreading: false })
    });

    const payload = JSON.stringify({ type: "email.received", data: { email_id: "re_conc_1" } });
    const headers = signSvixHeaders(payload, { id: "msg_conc_1" });
    const [r1, r2] = await Promise.all([
      concurrentService.ingestWebhook({ rawBody: payload, headers }),
      concurrentService.ingestWebhook({ rawBody: payload, headers })
    ]);
    assert.equal(r1.accepted, true);
    assert.equal(r2.accepted, true);
    assert.equal(store.emails.get("re_conc_1")?.processingStatus, InboundProcessingStatus.PROCESSED);

    // 2. Provider timeout test
    const timeoutReceiving = createInboundEmailReceivingService({
      getClient: () => ({
        emails: {
          receiving: {
            get: () => new Promise(() => {}) // never resolves
          }
        }
      }),
      timeoutMs: 25,
      maxRetries: 1,
      sleep: async () => {}
    });
    await assert.rejects(
      () => timeoutReceiving.getReceivedEmail("re_timeout_1"),
      (err) => err instanceof AppError && err.statusCode === 502
    );

    // 3. DB failure then retry recovery
    const origFindOneAndUpdate = InboundEmailModel.findOneAndUpdate;
    let failSecondCall = true;
    InboundEmailModel.findOneAndUpdate = async (filter, update, opts) => {
      if (failSecondCall && update.$set?.processingStatus === InboundProcessingStatus.PROCESSED) {
        failSecondCall = false;
        throw new Error("Simulated transient MongoDB write failure");
      }
      return origFindOneAndUpdate(filter, update, opts);
    };

    const recoveryPayload = JSON.stringify({ type: "email.received", data: { email_id: "re_recover_1" } });
    const recoveryHeaders = signSvixHeaders(recoveryPayload, { id: "msg_recover_1" });

    await assert.rejects(() =>
      concurrentService.ingestWebhook({ rawBody: recoveryPayload, headers: recoveryHeaders })
    );
    assert.equal(store.emails.get("re_recover_1")?.processingStatus, InboundProcessingStatus.FAILED);

    // Replay same webhook after DB recovers
    const recovered = await concurrentService.ingestWebhook({ rawBody: recoveryPayload, headers: recoveryHeaders });
    assert.equal(recovered.accepted, true);
    assert.equal(recovered.duplicate, false);
    assert.equal(store.emails.get("re_recover_1")?.processingStatus, InboundProcessingStatus.PROCESSED);
    assert.equal(store.emails.get("re_recover_1")?.lastProcessingError, undefined);
  } finally {
    store.restore();
  }
});

test("historical import deduplication skips already-processed emails", async () => {
  const store = setupInMemoryStores();
  try {
    let fetched = 0;
    const service = createInboundEmailIngestionService({
      receivingService: {
        getReceivedEmail: async (id) => {
          fetched += 1;
          return {
            object: "email",
            id,
            to: ["hello@upwrite.dev"],
            from: "partner@example.com",
            created_at: "2026-12-28T09:00:00.000Z",
            subject: "Partnership",
            html: "<p>Hi</p>",
            text: "Hi",
            headers: {},
            bcc: [],
            cc: [],
            reply_to: [],
            message_id: "<p1@example.com>",
            attachments: []
          };
        },
        listReceivedAttachments: async () => ({ object: "list", data: [], has_more: false })
      },
      resolveConversation: async () => ({ conversationId: "507f1f77bcf86cd799439099", matchedByThreading: false })
    });

    const first = await service.processReceivedEmailById("re_hist_1", { source: InboundEmailSource.HISTORICAL_IMPORT });
    const second = await service.processReceivedEmailById("re_hist_1", { source: InboundEmailSource.HISTORICAL_IMPORT });
    assert.equal(first.status, "processed");
    assert.equal(second.status, "skipped_duplicate");
    assert.equal(fetched, 1);
  } finally {
    store.restore();
  }
});

test("Express HTTP webhook raw-body handling, admin RBAC, cache headers, and privilege escalation prevention", async () => {
  const store = setupInMemoryStores();
  const origIngest = inboundEmailIngestionService.ingestWebhook;
  const originalUserExists = UserModel.exists;
  const originalSessionExists = RefreshTokenModel.exists;
  const sessionId = "507f1f77bcf86cd799439090";
  let currentAdmin = true;
  let activeSession = true;
  UserModel.exists = async (filter) => currentAdmin && filter._id === ADMIN_ID && filter.role === UserRole.ADMIN;
  RefreshTokenModel.exists = async (filter) => activeSession && filter._id === sessionId && filter.user === ADMIN_ID;

  // Privilege escalation check: registerSchema strips/ignores role
  const regParsed = registerSchema.parse({
    body: {
      name: "Normal User",
      username: "normaluser",
      email: "normal@example.com",
      password: "Password123!",
      role: "admin"
    }
  });
  assert.equal("role" in regParsed.body, false);
  assert.deepEqual(updateProfileSchema.parse({
    body: { name: "Normal User", role: "admin", $set: { role: "admin" } }
  }).body, { name: "Normal User" });

  store.emails.set("re_admin_1", {
    _id: "507f1f77bcf86cd799439055",
    resendEmailId: "re_admin_1",
    fromName: "Reader",
    fromEmail: "reader@example.com",
    to: ["support@upwrite.dev"],
    matchedRecipients: ["support@upwrite.dev"],
    isUnknownRecipient: false,
    category: InboundEmailCategory.SUPPORT,
    subject: "Question",
    snippet: "How do I export?",
    textBody: "How do I export?",
    sanitizedHtml: "<p>How do I export?</p>",
    attachments: [],
    receivedAt: new Date("2026-12-28T10:00:00.000Z"),
    isRead: false,
    isArchived: false,
    processingStatus: InboundProcessingStatus.PROCESSED,
    source: InboundEmailSource.WEBHOOK,
    createdAt: new Date()
  });

  const server = await startTestServer();
  try {
    // 1. Unauthenticated admin access -> 401
    const unauthRes = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails`);
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.headers.get("cache-control"), "no-store, private");

    // 2. Regular user -> 403
    const userToken = signAccessToken({ sub: USER_ID, role: UserRole.USER, emailVerified: true });
    const userRes = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails`, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    assert.equal(userRes.status, 403);

    // 3. Moderator -> 403
    const modToken = signAccessToken({ sub: USER_ID, role: UserRole.MODERATOR, emailVerified: true });
    const modRes = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails/summary`, {
      headers: { Authorization: `Bearer ${modToken}` }
    });
    assert.equal(modRes.status, 403);

    // 4. Admin -> 200 with Cache-Control: no-store, private
    const adminToken = signAccessToken({ sub: ADMIN_ID, role: UserRole.ADMIN, emailVerified: true, sessionId });
    const adminListRes = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(adminListRes.status, 200);
    assert.equal(adminListRes.headers.get("cache-control"), "no-store, private");
    const listJson = await adminListRes.json();
    assert.equal(listJson.data.items.length, 1);

    const adminMarkReadRes = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails/507f1f77bcf86cd799439055/read`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ isRead: true })
    });
    assert.equal(adminMarkReadRes.status, 200);
    assert.equal(store.emails.get("re_admin_1")?.isRead, true);

    activeSession = false;
    const revoked = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails/summary`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(revoked.status, 401);
    activeSession = true;
    currentAdmin = false;
    const demoted = await fetch(`${server.baseUrl}/api/v1/admin/inbound-emails/507f1f77bcf86cd799439055`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(demoted.status, 403);

    // 5. HTTP raw-body webhook preserves exact raw payload through Express middleware
    let capturedRawBody = null;
    inboundEmailIngestionService.ingestWebhook = async ({ rawBody }) => {
      capturedRawBody = rawBody;
      return { status: "ignored_event", eventType: "email.delivered" };
    };
    const rawPayload = '{"type":"email.delivered","data":{"email_id":"re_http_1"}}';
    const headers = signSvixHeaders(rawPayload);
    const webhookRes = await fetch(`${server.baseUrl}/api/v1/webhooks/resend`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "svix-id": headers.id,
        "svix-timestamp": headers.timestamp,
        "svix-signature": headers.signature
      },
      body: rawPayload
    });
    assert.equal(webhookRes.status, 200);
    assert.equal(capturedRawBody, rawPayload);
  } finally {
    UserModel.exists = originalUserExists;
    RefreshTokenModel.exists = originalSessionExists;
    inboundEmailIngestionService.ingestWebhook = origIngest;
    await server.close();
    store.restore();
  }
});
