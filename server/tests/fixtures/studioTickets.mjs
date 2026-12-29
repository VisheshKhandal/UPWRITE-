import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
export const studioPassword = "Local-Studio-Test42!";

export async function createStudioFixture({ clientOrigin = "http://127.0.0.1:5179", queueSize = 0 } = {}) {
  const target = process.env.STUDIO_TEST_MONGO_URL;
  if (!target || !/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(target)) {
    throw new Error("Set STUDIO_TEST_MONGO_URL to a dedicated loopback MongoDB listener, without a database name.");
  }
  const database = `upwrite_studio_test_${randomUUID().replaceAll("-", "")}`;
  Object.assign(process.env, {
    NODE_ENV: "test",
    API_VERSION: "v1",
    MONGO_URI: `${target.replace(/\/$/, "")}/${database}`,
    CLIENT_URL: clientOrigin,
    CLIENT_ORIGINS: clientOrigin,
    COOKIE_DOMAIN: "",
    EMAIL_MODE: "development",
    RESEND_API_KEY: "",
    SENDING_EMAIL_RESEND_API_KEY: "",
    RECEIVING_EMAIL_RESEND_API_KEY: "",
    ACCESS_TOKEN_SECRET: "studio-fixture-access-only-2026",
    REFRESH_TOKEN_SECRET: "studio-fixture-refresh-only-2026"
  });

  const mongoose = require("mongoose");
  const bcrypt = require("bcryptjs");
  const jwt = require("jsonwebtoken");
  const { createApp } = require("../../src/app.ts");
  const { env } = require("../../src/config/env.ts");
  const { UserModel, UserRole } = require("../../src/models/User.ts");
  const { RefreshTokenModel } = require("../../src/models/RefreshToken.ts");
  const { InboundEmailModel, InboundEmailCategory } = require("../../src/models/InboundEmail.ts");
  const { SupportTicketModel } = require("../../src/models/SupportTicket.ts");
  const { supportTickets } = require("../../src/services/supportTickets.service.ts");
  const { signAccessToken } = require("../../src/utils/tokens.ts");

  let listener;
  const disconnect = async () => {
    if (listener) await new Promise((resolve) => listener.close(resolve));
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  };
  try {
    await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 7000 });
    await Promise.all([UserModel.init(), RefreshTokenModel.init(), InboundEmailModel.init(), SupportTicketModel.init()]);
    const passwordHash = await bcrypt.hash(studioPassword, 10);
    const makeAccount = (name, username, role) => UserModel.create({
      name, username, role, passwordHash, email: `${username}@example.test`, emailVerified: true,
      introCompleted: true, appearanceSettings: { theme: "light", accentColor: "violet" },
      securitySettings: { emailAlerts: false }
    });
    const admin = await makeAccount("Studio Test Admin", "ticket_admin", UserRole.ADMIN);
    const agent = await makeAccount("Studio Test Agent", "ticket_agent", UserRole.ADMIN);
    const user = await makeAccount("Studio Test Reader", "ticket_reader", UserRole.USER);
    const makeEmail = (suffix, extra = {}) => InboundEmailModel.create({
      resendEmailId: `ticket-fixture-${suffix}`,
      fromRaw: "Synthetic Contact <contact@example.test>", fromName: "Synthetic Contact",
      fromEmail: "contact@example.test", to: ["support@example.test"], category: InboundEmailCategory.SUPPORT,
      subject: "Workspace export [QA]", snippet: "Synthetic support message", textBody: "Plain text <img src=https://example.test/never-load>",
      receivedAt: new Date(), ...extra
    });
    const source = await makeEmail("source", {
      internetMessageId: "<root@example.test>", threadingHeaders: { messageId: "<root@example.test>" }
    });
    const reply = await makeEmail("reply", {
      subject: "Follow-up with a different subject",
      threadingHeaders: { messageId: "<reply@example.test>", references: ["<root@example.test>"] }
    });
    const unrelated = await makeEmail("unrelated", { threadingHeaders: { messageId: "<independent@example.test>" } });
    const forged = await makeEmail("forged", {
      subject: "Unrelated sender", fromEmail: "different@example.test",
      threadingHeaders: { inReplyTo: "<root@example.test>" }
    });
    const feedback = await makeEmail("feedback", { subject: "Feedback about the editor", category: InboundEmailCategory.FEEDBACK });
    const general = await makeEmail("general", { category: InboundEmailCategory.GENERAL_ENQUIRIES });
    for (let i = 0; i < queueSize; i += 1) {
      const item = await makeEmail(`queue-${i}`, {
        subject: `Synthetic queue ticket ${i + 1}`, category: InboundEmailCategory.BUG_REPORTS,
        receivedAt: new Date(Date.now() - 60000 * (i + 1))
      });
      await supportTickets.create(String(item._id), String(admin._id));
    }

    const activeSession = await RefreshTokenModel.create({
      user: admin._id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 600000)
    });
    const adminClaims = { sub: String(admin._id), role: UserRole.ADMIN, emailVerified: true, sessionId: String(activeSession._id) };
    listener = await new Promise((resolve, reject) => {
      const server = createApp().listen(0, "127.0.0.1", () => resolve(server));
      server.once("error", reject);
    });
    return {
      url: `http://127.0.0.1:${listener.address().port}/api/v1`,
      admin, agent, user, source, reply, unrelated, forged, feedback, general, activeSession,
      adminToken: signAccessToken(adminClaims),
      userToken: signAccessToken({ sub: String(user._id), role: UserRole.USER, emailVerified: true }),
      expiredToken: jwt.sign(adminClaims, env.ACCESS_TOKEN_SECRET, { expiresIn: -1 }),
      revoke: () => RefreshTokenModel.updateOne({ _id: activeSession._id }, { revokedAt: new Date() }),
      countTickets: (filter) => SupportTicketModel.countDocuments(filter),
      disconnect
    };
  } catch (error) {
    await disconnect();
    throw error;
  }
}
