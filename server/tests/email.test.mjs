import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/upwrite-test";
process.env.ACCESS_TOKEN_SECRET ??= "test-access-token-secret-minimum-24-chars";
process.env.REFRESH_TOKEN_SECRET ??= "test-refresh-token-secret-minimum-24-chars";
process.env.SENDING_EMAIL_RESEND_API_KEY ??= "re_test_sending_key";
process.env.EMAIL_FROM ??= "Upwrite <noreply@send.upwrite.dev>";
process.env.CLIENT_URL ??= "https://upwrite.dev";

const require = createRequire(import.meta.url);

const { parseEnv, DEFAULT_EMAIL_FROM } = require("../src/config/env.ts");
const { EMAIL_LOGO_CID, EMAIL_LOGO_CID_SRC, getEmailLogoPngBuffer } = require("../src/config/emailLogo.ts");
const { createEmailService } = require("../src/services/email.service.ts");
const {
  buildEmailLoginOtpEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildSecurityNotificationEmail,
  buildVerificationOtpEmail,
  buildWelcomeEmail,
  escapeHtml,
  PUBLIC_BRAND_URL,
  sanitizeUrl
} = require("../src/services/emailTemplates.ts");
const { createAccountSecurityEmailService } = require("../src/services/accountSecurityEmail.service.ts");
const { AuthTokenModel, AuthTokenPurpose } = require("../src/models/AuthToken.ts");
const { RefreshTokenModel } = require("../src/models/RefreshToken.ts");
const { SecurityEventModel } = require("../src/models/SecurityEvent.ts");
const { UserModel } = require("../src/models/User.ts");
const { authService } = require("../src/services/auth.service.ts");
const { requireAuth, requireAuthOrVerificationSession } = require("../src/middleware/auth.ts");
const {
  hashEmailLoginOtp,
  hashEmailOtp,
  hashPasswordResetToken,
  signEmailLoginChallengeToken,
  signEmailVerificationToken
} = require("../src/utils/tokens.ts");
const { AppError } = require("../src/utils/AppError.ts");

const USER_ID = "507f1f77bcf86cd799439011";

const buildInMemoryAuthHarness = (initialUser) => {
  const tokensStore = [];
  const userState = { ...initialUser };

  const orig = {
    userFindOne: UserModel.findOne,
    userFindOneAndUpdate: UserModel.findOneAndUpdate,
    userUpdateOne: UserModel.updateOne,
    userFindById: UserModel.findById,
    userExists: UserModel.exists,
    userCreate: UserModel.create,
    authFindOne: AuthTokenModel.findOne,
    authFindOneAndUpdate: AuthTokenModel.findOneAndUpdate,
    authCount: AuthTokenModel.countDocuments,
    authCreate: AuthTokenModel.create,
    authUpdateMany: AuthTokenModel.updateMany,
    authUpdateOne: AuthTokenModel.updateOne,
    secCreate: SecurityEventModel.create,
    refreshUpdateMany: RefreshTokenModel.updateMany,
    refreshCreate: RefreshTokenModel.create
  };

  const makeUserDoc = () => ({
    ...userState,
    save: async function save() {
      Object.assign(userState, this);
    }
  });

  UserModel.findOne = (filter = {}) => {
    let matches = !userState.deletedAt;
    if (filter.suspendedAt?.$exists === false && userState.suspendedAt) matches = false;
    if (filter.email && filter.email !== userState.email) matches = false;
    const doc = matches ? makeUserDoc() : null;
    return {
      select: async () => doc,
      then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject)
    };
  };

  UserModel.findById = () => ({
    select: () => ({
      lean: async () => ({ ...userState })
    })
  });

  UserModel.findOneAndUpdate = (filter = {}, update = {}) => {
    let matched = !userState.deletedAt;
    if (filter.suspendedAt?.$exists === false && userState.suspendedAt) matched = false;
    if (filter.email && filter.email !== userState.email) matched = false;
    if (filter.emailVerified === false && userState.emailVerified) matched = false;
    if (filter.emailVerified === true && !userState.emailVerified) matched = false;

    if (matched && Array.isArray(filter.$or)) {
      const orMatched = filter.$or.some((clause) => {
        if ("welcomeEmailSentAt" in clause) {
          if (clause.welcomeEmailSentAt?.$exists === false) return userState.welcomeEmailSentAt === undefined;
          if (clause.welcomeEmailSentAt === null) return userState.welcomeEmailSentAt === null;
        }
        if ("lastVerificationEmailSentAt" in clause) {
          const val = userState.lastVerificationEmailSentAt;
          if (clause.lastVerificationEmailSentAt?.$exists === false) return val === undefined;
          if (clause.lastVerificationEmailSentAt === null) return val === null;
          if (clause.lastVerificationEmailSentAt?.$lte) return val && val <= clause.lastVerificationEmailSentAt.$lte;
        }
        if ("lastEmailLoginSentAt" in clause) {
          const val = userState.lastEmailLoginSentAt;
          if (clause.lastEmailLoginSentAt?.$exists === false) return val === undefined;
          if (clause.lastEmailLoginSentAt === null) return val === null;
          if (clause.lastEmailLoginSentAt?.$lte) return val && val <= clause.lastEmailLoginSentAt.$lte;
        }
        if ("lastPasswordResetEmailSentAt" in clause) {
          const val = userState.lastPasswordResetEmailSentAt;
          if (clause.lastPasswordResetEmailSentAt?.$exists === false) return val === undefined;
          if (clause.lastPasswordResetEmailSentAt === null) return val === null;
          if (clause.lastPasswordResetEmailSentAt?.$lte) return val && val <= clause.lastPasswordResetEmailSentAt.$lte;
        }
        return false;
      });
      if (!orMatched) matched = false;
    }

    const res = matched ? (Object.assign(userState, update.$set ?? {}), makeUserDoc()) : null;
    return {
      select: async () => res,
      then: (resolve, reject) => Promise.resolve(res).then(resolve, reject)
    };
  };

  UserModel.updateOne = async (_filter, update = {}) => {
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) delete userState[k];
    }
    if (update.$set) Object.assign(userState, update.$set);
    return { modifiedCount: 1 };
  };

  SecurityEventModel.create = async (doc) => ({ _id: `sec_${Date.now()}`, ...doc });

  AuthTokenModel.findOne = (filter = {}) => ({
    sort: () => {
      const matches = tokensStore
        .filter((t) => {
          if (filter.purpose && t.purpose !== filter.purpose) return false;
          if (filter.consumedAt?.$exists === false && t.consumedAt) return false;
          if (filter.invalidatedAt?.$exists === false && t.invalidatedAt) return false;
          return true;
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      const doc = matches[0] ?? null;
      return {
        lean: async () => (doc ? { ...doc } : null),
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject)
      };
    }
  });

  AuthTokenModel.countDocuments = async (filter = {}) =>
    tokensStore.filter((t) => (!filter.purpose || t.purpose === filter.purpose)).length;

  AuthTokenModel.updateMany = async (filter = {}, update = {}) => {
    for (const tok of tokensStore) {
      if (filter._id?.$ne && tok._id === filter._id.$ne) continue;
      if (filter.purpose && tok.purpose !== filter.purpose) continue;
      if (filter.consumedAt?.$exists === false && tok.consumedAt) continue;
      if (filter.invalidatedAt?.$exists === false && tok.invalidatedAt) continue;
      Object.assign(tok, update.$set);
    }
    return { modifiedCount: 1 };
  };

  AuthTokenModel.updateOne = async (filter = {}, update = {}) => {
    const tok = tokensStore.find((t) => t._id === filter._id);
    if (tok && update.$set) Object.assign(tok, update.$set);
    return { modifiedCount: tok ? 1 : 0 };
  };

  AuthTokenModel.create = async (doc) => {
    const created = {
      _id: `tok_${tokensStore.length + 1}`,
      createdAt: new Date(Date.now() + tokensStore.length),
      ...doc
    };
    tokensStore.push(created);
    return created;
  };

  AuthTokenModel.findOneAndUpdate = async (filter = {}, update = {}) => {
    const tok = tokensStore.find((t) => {
      if (filter._id && t._id !== filter._id) return false;
      if (filter.purpose && t.purpose !== filter.purpose) return false;
      if (filter.tokenHash && t.tokenHash !== filter.tokenHash) return false;
      if (filter.consumedAt?.$exists === false && t.consumedAt) return false;
      if (filter.invalidatedAt?.$exists === false && t.invalidatedAt) return false;
      if (filter.expiresAt?.$gt && t.expiresAt <= filter.expiresAt.$gt) return false;
      if (filter.attempts?.$lt !== undefined && !(t.attempts < filter.attempts.$lt)) return false;
      return true;
    });
    if (!tok) return null;
    if (update.$inc?.attempts) tok.attempts += update.$inc.attempts;
    if (update.$set) Object.assign(tok, update.$set);
    return { ...tok };
  };

  return {
    userState,
    tokensStore,
    restore: () => {
      UserModel.findOne = orig.userFindOne;
      UserModel.findOneAndUpdate = orig.userFindOneAndUpdate;
      UserModel.updateOne = orig.userUpdateOne;
      UserModel.findById = orig.userFindById;
      UserModel.exists = orig.userExists;
      UserModel.create = orig.userCreate;
      AuthTokenModel.findOne = orig.authFindOne;
      AuthTokenModel.findOneAndUpdate = orig.authFindOneAndUpdate;
      AuthTokenModel.countDocuments = orig.authCount;
      AuthTokenModel.create = orig.authCreate;
      AuthTokenModel.updateMany = orig.authUpdateMany;
      AuthTokenModel.updateOne = orig.authUpdateOne;
      SecurityEventModel.create = orig.secCreate;
      RefreshTokenModel.updateMany = orig.refreshUpdateMany;
      RefreshTokenModel.create = orig.refreshCreate;
    }
  };
};

test("Zod env parser supports SENDING_EMAIL_RESEND_API_KEY, omits optional Contact vars safely, and rejects personal senders in production", () => {
  const validProdWithoutContact = parseEnv({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://localhost:27017/upwrite",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    REFRESH_TOKEN_SECRET: "b".repeat(32),
    SENDING_EMAIL_RESEND_API_KEY: "re_live_123",
    CLIENT_ORIGIN: "https://upwrite.dev"
  });
  assert.equal(validProdWithoutContact.success, true);
  if (validProdWithoutContact.success) {
    assert.equal(validProdWithoutContact.data.EMAIL_FROM, DEFAULT_EMAIL_FROM);
    assert.equal(validProdWithoutContact.data.SENDING_EMAIL_RESEND_API_KEY, "re_live_123");
    assert.equal(validProdWithoutContact.data.CLIENT_URL, "https://upwrite.dev");
    assert.equal(validProdWithoutContact.data.ADMIN_EMAIL, undefined);
    assert.equal(validProdWithoutContact.data.REPLY_TO_EMAIL, undefined);
  }

  const validProdDualDomain = parseEnv({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://localhost:27017/upwrite",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    REFRESH_TOKEN_SECRET: "b".repeat(32),
    SENDING_EMAIL_RESEND_API_KEY: "re_live_123",
    CLIENT_ORIGIN: "https://upwrite.dev",
    CLIENT_ORIGINS: "https://upwrite-eta.vercel.app",
    CLIENT_URL: "https://upwrite.dev"
  });
  assert.equal(validProdDualDomain.success, true);
  if (validProdDualDomain.success) {
    assert.deepEqual(validProdDualDomain.data.CLIENT_ORIGINS.sort(), [
      "https://upwrite-eta.vercel.app",
      "https://upwrite.dev"
    ]);
  }

  const missingProdKey = parseEnv({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://localhost:27017/upwrite",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    REFRESH_TOKEN_SECRET: "b".repeat(32),
    EMAIL_FROM: "Upwrite <noreply@send.upwrite.dev>"
  });
  assert.equal(missingProdKey.success, false);

  const personalSenderProd = parseEnv({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://localhost:27017/upwrite",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    REFRESH_TOKEN_SECRET: "b".repeat(32),
    SENDING_EMAIL_RESEND_API_KEY: "re_live_123",
    EMAIL_FROM: "Upwrite <team@gmail.com>"
  });
  assert.equal(personalSenderProd.success, false);
});

test("Email templates escape user input, sanitize URLs, and include plain-text alternatives", () => {
  assert.equal(escapeHtml('<script>alert("xss")</script>'), "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  assert.equal(sanitizeUrl("javascript:alert(1)", "https://upwrite.dev"), "https://upwrite.dev");

  const otpMail = buildVerificationOtpEmail({
    name: '<img src=x onerror=alert(1)>',
    otp: "654321",
    expiresMinutes: 15,
    appUrl: "http://localhost:5173"
  });
  assert.match(otpMail.subject, /654321/);
  assert.match(otpMail.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(otpMail.html.includes("<img src=x"), false);
  assert.match(otpMail.html, /cid:upwrite-logo/);
  assert.equal(otpMail.html.includes("http://localhost"), false);
  assert.match(otpMail.text, /654321/);

  const welcomeMail = buildWelcomeEmail({ name: "Vishesh", username: "vishesh", appUrl: "https://upwrite.dev" });
  assert.match(welcomeMail.html, /@vishesh/);

  const resetMail = buildPasswordResetEmail({
    name: "Vishesh",
    resetUrl: "http://localhost:5173/reset-password?token=abc123",
    expiresMinutes: 30,
    appUrl: "http://localhost:5173"
  });
  // Action URL preserves local dev link, while footer brand URL stays on official https://upwrite.dev
  assert.match(resetMail.html, /http:\/\/localhost:5173\/reset-password\?token=abc123/);
  assert.match(resetMail.html, new RegExp(PUBLIC_BRAND_URL.replace(".", "\\.")));
  assert.equal(resetMail.html.includes(">localhost:5173<"), false);

  const loginOtpMail = buildEmailLoginOtpEmail({
    name: "Vishesh",
    otp: "847291",
    expiresMinutes: 10,
    requestedAt: new Date("2026-12-28T08:00:00.000Z"),
    device: "Desktop device",
    browser: "Chrome 132",
    os: "Windows"
  });
  assert.match(loginOtpMail.subject, /847291/);
  assert.match(loginOtpMail.html, new RegExp(EMAIL_LOGO_CID_SRC.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(loginOtpMail.html, /10 minutes/);
  assert.match(loginOtpMail.text, /847291/);

  const changedMail = buildPasswordChangedEmail({
    name: "Vishesh",
    changedAt: new Date("2026-12-28T08:00:00.000Z"),
    device: "Desktop device",
    browser: "Chrome 132",
    os: "Windows",
    appUrl: "https://upwrite.dev"
  });
  assert.match(changedMail.html, /Dec 28, 2026/);

  const secMail = buildSecurityNotificationEmail({
    name: "Vishesh",
    subject: "2FA enabled",
    heading: "2FA enabled",
    summary: "Two-factor authentication was enabled.",
    occurredAt: new Date("2026-12-28T08:00:00.000Z"),
    appUrl: "https://upwrite.dev"
  });
  assert.match(secMail.html, /Two-factor authentication was enabled\./);
});

test("Email service bounds hanging timeouts, aborts AbortSignal, and reuses exact idempotencyKey & payload on retries", async () => {
  // 1. Hanging transport that ignores AbortSignal is still bounded by Promise.race timeout, and aborts signal
  const abortedFlags = [];
  const seenPayloads = [];
  const seenKeys = [];
  const hangingClient = {
    emails: {
      send: (payload, opts) => {
        seenPayloads.push(payload);
        seenKeys.push(opts?.idempotencyKey);
        opts?.signal?.addEventListener("abort", () => abortedFlags.push(true));
        return new Promise(() => {
          // Intentionally never resolves
        });
      }
    }
  };

  const timeoutService = createEmailService({
    getClient: () => hangingClient,
    timeoutMs: 25,
    maxRetries: 1,
    sleep: async () => undefined
  });

  await assert.rejects(
    () =>
      timeoutService.sendEmail({
        to: "user@example.com",
        subject: "Timeout check",
        html: "<p>Hello</p>",
        text: "Hello",
        category: "dev_test",
        idempotencyKey: "stable-key-1"
      }),
    (err) => err instanceof AppError && err.statusCode === 502
  );

  assert.equal(abortedFlags.length, 2);
  assert.deepEqual(seenKeys, ["stable-key-1", "stable-key-1"]);
  assert.strictEqual(seenPayloads[0], seenPayloads[1]);

  // 2. Non-retryable invalid_api_key fails immediately without leaking secrets
  const badKeyService = createEmailService({
    getClient: () => ({
      emails: {
        send: async () => ({
          data: null,
          error: { name: "invalid_api_key", statusCode: 401, message: "API key re_secret_123 is invalid" },
          headers: null
        })
      }
    }),
    maxRetries: 2,
    sleep: async () => undefined
  });
  await assert.rejects(
    () =>
      badKeyService.sendEmail({
        to: "user@example.com",
        subject: "Test",
        html: "<p>Test</p>",
        text: "Test",
        category: "dev_test"
      }),
    (err) => err instanceof AppError && err.statusCode === 503 && !err.message.includes("re_secret_123")
  );
});

test("Concurrent OTP resend, attempt exhaustion, expired OTP rejection, and welcome rollback behave atomically", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Vishesh",
    username: "vishesh",
    email: "vishesh@example.com",
    emailVerified: false
  });

  try {
    const sentOtps = [];
    let failWelcome = true;
    let welcomeCalls = 0;

    const mockMailer = {
      sendVerificationOtp: async (params) => {
        sentOtps.push(params);
        return { id: `re_otp_${sentOtps.length}`, accepted: true, attempts: 1, category: "email_verification" };
      },
      sendEmailLoginOtp: async () => ({ id: "re_login", accepted: true, attempts: 1, category: "email_login" }),
      sendWelcomeEmail: async () => {
        welcomeCalls += 1;
        if (failWelcome) {
          throw new AppError("Resend rejected", 502);
        }
        return { id: `re_welcome_${welcomeCalls}`, accepted: true, attempts: 1, category: "welcome" };
      },
      sendPasswordResetEmail: async () => ({ id: "re_reset", accepted: true, attempts: 1, category: "password_reset" }),
      sendPasswordChangedEmail: async () => ({ id: "re_pwd", accepted: true, attempts: 1, category: "password_changed" }),
      sendSecurityNotificationEmail: async () => ({ id: "re_sec", accepted: true, attempts: 1, category: "security_alert" })
    };

    const svc = createAccountSecurityEmailService(mockMailer, "https://upwrite.dev");

    // Concurrent resend burst: only 1 can acquire cooldown lock, the other gets 429
    const [r1, r2] = await Promise.allSettled([
      svc.sendVerificationOtpForUser({ userId: USER_ID, context: {}, enforceCooldown: true }),
      svc.sendVerificationOtpForUser({ userId: USER_ID, context: {}, enforceCooldown: true })
    ]);
    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 429);
    assert.equal(sentOtps.length, 1);
    assert.equal(harness.tokensStore[0].tokenHash, hashEmailOtp(sentOtps[0].otp, USER_ID, harness.userState.email));

    // Expired OTP is rejected explicitly even if not yet deleted by MongoDB TTL
    harness.tokensStore[0].expiresAt = new Date(Date.now() - 1000);
    await assert.rejects(
      () => svc.verifyEmailOtpForUser({ userId: USER_ID, code: sentOtps[0].otp, context: {} }),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // Issue fresh OTP, simulate 5 concurrent wrong attempts + 1 right attempt race:
    // At 4 wrong attempts, if 5th wrong wins first, the valid OTP cannot be consumed
    harness.userState.lastVerificationEmailSentAt = new Date(Date.now() - 65_000);
    await svc.sendVerificationOtpForUser({ userId: USER_ID, context: {}, enforceCooldown: true });
    const latestOtp = sentOtps[1].otp;
    harness.tokensStore[1].attempts = 4;

    const [wrong5, concurrentRight] = await Promise.allSettled([
      svc.verifyEmailOtpForUser({ userId: USER_ID, code: "000000", context: {} }),
      svc.verifyEmailOtpForUser({ userId: USER_ID, code: latestOtp, context: {} })
    ]);
    // Because JS event loop runs synchronous increments/consumptions sequentially, whichever runs second MUST fail
    const results = [wrong5, concurrentRight];
    assert.equal(results.filter((r) => r.status === "fulfilled").length <= 1, true);
    if (wrong5.status === "rejected" && concurrentRight.status === "fulfilled") {
      // Valid beat wrong5; user is verified
      assert.equal(harness.userState.emailVerified, true);
    } else {
      // Wrong5 hit 5th attempt -> token invalidated -> valid cannot verify
      assert.equal(wrong5.status, "rejected");
      assert.equal(concurrentRight.status, "rejected");
      assert.equal(harness.userState.emailVerified, false);

      // Issue 3rd OTP and verify cleanly while welcome fails on 1st try
      harness.userState.lastVerificationEmailSentAt = new Date(Date.now() - 65_000);
      await svc.sendVerificationOtpForUser({ userId: USER_ID, context: {}, enforceCooldown: true });
      const otp3 = sentOtps[2].otp;
      await svc.verifyEmailOtpForUser({ userId: USER_ID, code: otp3, context: {} });
    }

    // Welcome email failure must NOT block verification AND must unset welcomeEmailSentAt so retry succeeds
    assert.equal(harness.userState.emailVerified, true);
    assert.equal(harness.userState.welcomeEmailSentAt, undefined);
    assert.equal(welcomeCalls, 1);

    // Retry succeeds once Resend recovers, and is then deduplicated
    failWelcome = false;
    const retryWelcome = await svc.sendWelcomeEmailIfEligible(USER_ID);
    assert.equal(retryWelcome.sent, true);
    assert.ok(harness.userState.welcomeEmailSentAt);

    const dupWelcome = await svc.sendWelcomeEmailIfEligible(USER_ID);
    assert.equal(dupWelcome.skipped, true);
    assert.equal(welcomeCalls, 2);
  } finally {
    harness.restore();
  }
});

test("Password reset handles expiry, concurrent consumption race, session revocation, and enumeration prevention", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Vishesh",
    username: "vishesh",
    email: "vishesh@example.com",
    passwordHash: "old_hash"
  });

  try {
    let revokedSessions = false;
    let passwordChangedEmails = 0;
    const sentResetLinks = [];

    RefreshTokenModel.updateMany = async () => {
      revokedSessions = true;
      return { modifiedCount: 2 };
    };

    const svc = createAccountSecurityEmailService(
      {
        sendVerificationOtp: async () => ({ id: "1", accepted: true, attempts: 1, category: "email_verification" }),
        sendEmailLoginOtp: async () => ({ id: "re_login", accepted: true, attempts: 1, category: "email_login" }),
        sendWelcomeEmail: async () => ({ id: "2", accepted: true, attempts: 1, category: "welcome" }),
        sendPasswordResetEmail: async (p) => {
          sentResetLinks.push(p.resetUrl);
          return { id: "re_reset", accepted: true, attempts: 1, category: "password_reset" };
        },
        sendPasswordChangedEmail: async () => {
          passwordChangedEmails += 1;
          return { id: "re_pwd", accepted: true, attempts: 1, category: "password_changed" };
        },
        sendSecurityNotificationEmail: async () => ({ id: "re_sec", accepted: true, attempts: 1, category: "security_alert" })
      },
      "https://upwrite.dev"
    );

    // Unknown email -> neutral response, no email sent
    const missingRes = await svc.requestPasswordReset("missing@example.com", {});
    assert.equal(missingRes.accepted, true);
    assert.equal(missingRes.dispatched, false);

    // Existing email -> link issued
    const okRes = await svc.requestPasswordReset("vishesh@example.com", {});
    assert.equal(okRes.dispatched, true);
    const rawToken = new URL(sentResetLinks[0]).searchParams.get("token");
    assert.equal(harness.tokensStore[0].tokenHash, hashPasswordResetToken(rawToken));

    // Expired reset token is rejected explicitly before TTL cleanup
    harness.tokensStore[0].expiresAt = new Date(Date.now() - 1000);
    await assert.rejects(
      () => svc.resetPasswordWithToken({ token: rawToken, newPassword: "NewStrongPassword1" }, {}),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // Restore valid expiry and run two concurrent reset requests with the same token: only 1 can succeed
    harness.tokensStore[0].expiresAt = new Date(Date.now() + 60_000);
    const [p1, p2] = await Promise.allSettled([
      svc.resetPasswordWithToken({ token: rawToken, newPassword: "NewStrongPassword1" }, {}),
      svc.resetPasswordWithToken({ token: rawToken, newPassword: "NewStrongPassword2" }, {})
    ]);
    assert.equal([p1, p2].filter((r) => r.status === "fulfilled").length, 1);
    assert.equal([p1, p2].filter((r) => r.status === "rejected").length, 1);
    assert.equal(revokedSessions, true);
    assert.equal(passwordChangedEmails, 1);
  } finally {
    harness.restore();
  }
});

test("New unverified users cannot bypass verification via direct API requests while legacy accounts retain compatibility", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Legacy User",
    username: "legacy",
    email: "legacy@example.com",
    passwordHash: "$2a$12$abcdefghijklmnopqrstuv",
    emailVerified: false,
    emailVerificationRequired: false,
    role: "user"
  });

  try {
    // 1. Scoped verificationToken is rejected by requireAuth (cannot access /articles, /posts, /settings, /auth/me)
    const verificationToken = signEmailVerificationToken(USER_ID);
    assert.throws(
      () =>
        requireAuth(
          { headers: { authorization: `Bearer ${verificationToken}` } },
          {},
          () => {}
        ),
      (err) => err instanceof AppError && err.statusCode === 401
    );

    // 2. Scoped verificationToken IS accepted by requireAuthOrVerificationSession (only for /verify-email & /resend)
    const req = { headers: { authorization: `Bearer ${verificationToken}` } };
    let nextCalled = false;
    requireAuthOrVerificationSession(req, {}, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user.id, USER_ID);

    // 3. New local registration sets emailVerificationRequired=true and returns NO accessToken
    UserModel.exists = async () => null;
    UserModel.create = async (doc) => {
      Object.assign(harness.userState, { _id: USER_ID, ...doc });
      return { _id: USER_ID, ...doc };
    };
    const regResult = await authService.register(
      { name: "New User", username: "newuser", email: "newuser@example.com", password: "Password123" },
      {}
    );
    assert.equal(regResult.requiresEmailVerification, true);
    assert.ok(regResult.verificationToken);
    assert.equal("accessToken" in regResult, false);
    assert.equal(harness.userState.emailVerificationRequired, true);
  } finally {
    harness.restore();
  }
});

test("OAuth enforces verified email evidence and clears unverified local passwords to prevent pre-hijacking", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Victim",
    username: "victim",
    email: "victim@example.com",
    passwordHash: "attacker_pre_registered_hash",
    provider: "local",
    emailVerified: false,
    emailVerificationRequired: true,
    role: "user"
  });

  try {
    let sessionsRevoked = false;
    RefreshTokenModel.updateMany = async () => {
      sessionsRevoked = true;
      return { modifiedCount: 0 };
    };
    RefreshTokenModel.create = async () => ({ _id: "rt_oauth" });

    // Unverified OAuth identity must be rejected
    await assert.rejects(
      () =>
        authService.loginWithOAuth(
          {
            provider: "google",
            providerId: "g-123",
            name: "Victim",
            email: "victim@example.com",
            emailVerified: false
          },
          {}
        ),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    // Verified OAuth identity clears unverified passwordHash and marks verified
    const res = await authService.loginWithOAuth(
      {
        provider: "google",
        providerId: "g-123",
        name: "Victim",
        email: "victim@example.com",
        emailVerified: true
      },
      { userAgent: "Mozilla/5.0 Chrome/132.0" }
    );
    assert.ok(res.accessToken);
    assert.equal(harness.userState.passwordHash, undefined);
    assert.equal(harness.userState.emailVerified, true);
    assert.equal(harness.userState.emailVerificationRequired, false);
    assert.equal(sessionsRevoked, true);
  } finally {
    harness.restore();
  }
});

test("Passwordless email login enforces eligibility, purpose isolation, expiry, concurrency, cooldown, and 2FA", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Vishesh",
    username: "vishesh",
    email: "vishesh@example.com",
    emailVerified: true,
    emailVerificationRequired: false,
    role: "user",
    securitySettings: { twoFactorEnabled: false, emailAlerts: true }
  });

  try {
    const sentLoginOtps = [];
    let failSend = false;

    const svc = createAccountSecurityEmailService(
      {
        sendVerificationOtp: async () => ({ id: "v_1", accepted: true, attempts: 1, category: "email_verification" }),
        sendEmailLoginOtp: async (p) => {
          if (failSend) throw new AppError("Provider outage", 502);
          sentLoginOtps.push(p);
          return { id: `re_login_${sentLoginOtps.length}`, accepted: true, attempts: 1, category: "email_login" };
        },
        sendWelcomeEmail: async () => ({ id: "w_1", accepted: true, attempts: 1, category: "welcome" }),
        sendPasswordResetEmail: async () => ({ id: "r_1", accepted: true, attempts: 1, category: "password_reset" }),
        sendPasswordChangedEmail: async () => ({ id: "p_1", accepted: true, attempts: 1, category: "password_changed" }),
        sendSecurityNotificationEmail: async () => ({ id: "s_1", accepted: true, attempts: 1, category: "security_alert" })
      },
      "https://upwrite.dev"
    );

    // 1. Unknown email -> neutral response, zero emails sent
    const unknownRes = await svc.requestEmailLoginOtp("unknown@example.com", {});
    assert.equal(unknownRes.accepted, true);
    assert.equal(unknownRes.dispatched, false);
    assert.equal(sentLoginOtps.length, 0);

    // 2. Unverified user -> ineligible, zero emails sent
    harness.userState.emailVerified = false;
    const unverifiedRes = await svc.requestEmailLoginOtp("vishesh@example.com", {});
    assert.equal(unverifiedRes.accepted, true);
    assert.equal(unverifiedRes.dispatched, false);
    assert.equal(sentLoginOtps.length, 0);

    // 3. Suspended user -> ineligible, zero emails sent
    harness.userState.emailVerified = true;
    harness.userState.suspendedAt = new Date();
    const suspendedRes = await svc.requestEmailLoginOtp("vishesh@example.com", {});
    assert.equal(suspendedRes.accepted, true);
    assert.equal(suspendedRes.dispatched, false);
    assert.equal(sentLoginOtps.length, 0);
    delete harness.userState.suspendedAt;

    // 4. Provider failure rolls back lastEmailLoginSentAt so user can retry immediately
    failSend = true;
    const failedDispatch = await svc.requestEmailLoginOtp("vishesh@example.com", {});
    assert.equal(failedDispatch.accepted, true);
    assert.equal(failedDispatch.dispatched, false);
    assert.equal(harness.userState.lastEmailLoginSentAt, undefined);
    failSend = false;

    // 5. Concurrent request burst -> atomic cooldown ensures only 1 OTP email is dispatched
    const [reqA, reqB] = await Promise.all([
      svc.requestEmailLoginOtp("vishesh@example.com", { userAgent: "Chrome/132.0" }),
      svc.requestEmailLoginOtp("vishesh@example.com", { userAgent: "Chrome/132.0" })
    ]);
    assert.equal([reqA.dispatched, reqB.dispatched].filter(Boolean).length, 1);
    assert.equal(sentLoginOtps.length, 1);
    const otp1 = sentLoginOtps[0].otp;
    const activeToken1 = harness.tokensStore[harness.tokensStore.length - 1];
    assert.equal(activeToken1.purpose, AuthTokenPurpose.EMAIL_LOGIN);
    assert.equal(activeToken1.tokenHash, hashEmailLoginOtp(otp1, USER_ID, "vishesh@example.com"));

    // 6. Purpose isolation: email_login OTP hash != email_verification OTP hash and cannot verify registration
    assert.notEqual(hashEmailLoginOtp(otp1, USER_ID, "vishesh@example.com"), hashEmailOtp(otp1, USER_ID, "vishesh@example.com"));
    harness.userState.emailVerified = false;
    await assert.rejects(
      () => svc.verifyEmailOtpForUser({ userId: USER_ID, code: otp1, context: {} }),
      (err) => err instanceof AppError && err.statusCode === 400
    );
    harness.userState.emailVerified = true;

    // 7. Invalid OTP increments attempts and locks after 5 attempts
    const challenge = signEmailLoginChallengeToken("vishesh@example.com");
    for (let i = 1; i <= 4; i += 1) {
      await assert.rejects(
        () => svc.verifyEmailLoginOtp({ challengeToken: challenge, code: "000000" }, {}),
        (err) => err instanceof AppError && err.statusCode === 400
      );
    }
    await assert.rejects(
      () => svc.verifyEmailLoginOtp({ challengeToken: challenge, code: "000000" }, {}),
      (err) => err instanceof AppError && err.statusCode === 429
    );

    // 8. Issue 2nd OTP, test expired rejection then valid concurrent verification (only 1 succeeds)
    harness.userState.lastEmailLoginSentAt = new Date(Date.now() - 65_000);
    await svc.requestEmailLoginOtp("vishesh@example.com", {});
    const otp2 = sentLoginOtps[1].otp;
    const latestToken = harness.tokensStore[harness.tokensStore.length - 1];

    latestToken.expiresAt = new Date(Date.now() - 1000);
    await assert.rejects(
      () => svc.verifyEmailLoginOtp({ challengeToken: challenge, code: otp2 }, {}),
      (err) => err instanceof AppError && err.statusCode === 400
    );

    latestToken.expiresAt = new Date(Date.now() + 60_000);
    const [v1, v2] = await Promise.allSettled([
      svc.verifyEmailLoginOtp({ challengeToken: challenge, code: otp2 }, {}),
      svc.verifyEmailLoginOtp({ challengeToken: challenge, code: otp2 }, {})
    ]);
    assert.equal([v1, v2].filter((r) => r.status === "fulfilled").length, 1);
    assert.equal([v1, v2].filter((r) => r.status === "rejected").length, 1);

    // 9. Reusing consumed OTP fails
    await assert.rejects(
      () => svc.verifyEmailLoginOtp({ challengeToken: challenge, code: otp2 }, {}),
      (err) => err instanceof AppError && err.statusCode === 400
    );
  } finally {
    harness.restore();
  }
});

test("Passwordless authService.verifyEmailLogin enforces TOTP 2FA when enabled and establishes session when disabled", async () => {
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Vishesh",
    username: "vishesh",
    email: "vishesh@example.com",
    emailVerified: true,
    emailVerificationRequired: false,
    role: "user",
    securitySettings: { twoFactorEnabled: true, emailAlerts: true }
  });

  try {
    RefreshTokenModel.create = async () => ({ _id: "rt_pwl" });
    const otp = "246810";
    await AuthTokenModel.create({
      user: USER_ID,
      email: "vishesh@example.com",
      purpose: AuthTokenPurpose.EMAIL_LOGIN,
      tokenHash: hashEmailLoginOtp(otp, USER_ID, "vishesh@example.com"),
      attempts: 0,
      maxAttempts: 5,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000)
    });

    const challenge = signEmailLoginChallengeToken("vishesh@example.com");
    const twoFaResult = await authService.verifyEmailLogin({ challengeToken: challenge, code: otp }, {});
    assert.equal("requiresTwoFactor" in twoFaResult, true);
    assert.equal("accessToken" in twoFaResult, false);

    // Now disable 2FA and verify a fresh code establishes full session
    harness.userState.securitySettings.twoFactorEnabled = false;
    const otp2 = "135790";
    await AuthTokenModel.create({
      user: USER_ID,
      email: "vishesh@example.com",
      purpose: AuthTokenPurpose.EMAIL_LOGIN,
      tokenHash: hashEmailLoginOtp(otp2, USER_ID, "vishesh@example.com"),
      attempts: 0,
      maxAttempts: 5,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000)
    });
    const sessionResult = await authService.verifyEmailLogin({ challengeToken: challenge, code: otp2 }, {});
    assert.ok(sessionResult.accessToken);
    assert.ok(sessionResult.refreshToken);
  } finally {
    harness.restore();
  }
});

test("Email service embeds optimized 96px PNG original Upwrite logo as inline CID attachment", async () => {
  const logoBuffer = getEmailLogoPngBuffer();
  assert.ok(Buffer.isBuffer(logoBuffer));
  assert.equal(logoBuffer.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(logoBuffer.readUInt32BE(16), 96);
  assert.equal(logoBuffer.readUInt32BE(20), 96);
  assert.ok(logoBuffer.length < 25_000);

  const sentPayloads = [];
  const svc = createEmailService({
    getClient: () => ({
      emails: {
        send: async (payload) => {
          sentPayloads.push(payload);
          return { data: { id: "re_logo_1" }, error: null };
        }
      }
    }),
    from: "Upwrite <noreply@send.upwrite.dev>"
  });

  await svc.sendVerificationOtp({
    to: "reader@example.com",
    name: "Reader",
    otp: "518293",
    expiresMinutes: 15,
    tokenId: "tok_logo_1"
  });
  await svc.sendEmailLoginOtp({
    to: "reader@example.com",
    name: "Reader",
    otp: "904112",
    expiresMinutes: 10,
    tokenId: "tok_logo_2",
    requestedAt: new Date("2026-12-28T10:00:00.000Z"),
    device: "Desktop device",
    browser: "Chrome 132",
    os: "Windows"
  });

  assert.equal(sentPayloads.length, 2);
  for (const payload of sentPayloads) {
    assert.match(payload.html, /cid:upwrite-logo/);
    assert.equal(Array.isArray(payload.attachments), true);
    assert.equal(payload.attachments.length, 1);
    assert.equal(payload.attachments[0].contentId, EMAIL_LOGO_CID);
    assert.equal(payload.attachments[0].contentType, "image/png");
    assert.equal(payload.attachments[0].filename, "upwrite-email-logo.png");
    assert.ok(Buffer.isBuffer(payload.attachments[0].content));
  }
});

test("Returning unverified local user receives verification OTP automatically on login when none is active", async () => {
  const bcrypt = require("bcryptjs");
  const { emailService } = require("../src/services/email.service.ts");
  const passwordHash = await bcrypt.hash("StrongPass1", 4);
  const harness = buildInMemoryAuthHarness({
    _id: USER_ID,
    name: "Returning",
    username: "returning_user",
    email: "returning@example.com",
    passwordHash,
    provider: "local",
    emailVerified: false,
    emailVerificationRequired: true,
    role: "user",
    securitySettings: { twoFactorEnabled: false, emailAlerts: true }
  });

  const origSendVerificationOtp = emailService.sendVerificationOtp;
  let dispatched = 0;
  emailService.sendVerificationOtp = async () => {
    dispatched += 1;
    return { id: "re_ret_1", accepted: true, attempts: 1, category: "email_verification" };
  };

  try {
    const loginRes = await authService.login({ emailOrUsername: "returning@example.com", password: "StrongPass1" }, {});
    assert.equal(loginRes.requiresEmailVerification, true);
    assert.ok(loginRes.verificationToken);
    assert.equal(loginRes.verificationEmailSent, true);
    assert.equal(dispatched, 1);

    // Second immediate login reuses active unexpired token instead of double-sending
    const loginRes2 = await authService.login({ emailOrUsername: "returning@example.com", password: "StrongPass1" }, {});
    assert.equal(loginRes2.requiresEmailVerification, true);
    assert.equal(loginRes2.verificationEmailSent, true);
    assert.equal(dispatched, 1);
  } finally {
    emailService.sendVerificationOtp = origSendVerificationOtp;
    harness.restore();
  }
});
