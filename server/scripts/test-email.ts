import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { emailConfig } from "../src/config/email";
import { EMAIL_LOGO_CID_SRC, EMAIL_LOGO_FILENAME, getEmailLogoPngBuffer } from "../src/config/emailLogo";
import { emailService } from "../src/services/email.service";
import {
  buildEmailLoginOtpEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildSecurityNotificationEmail,
  buildVerificationOtpEmail,
  buildWelcomeEmail,
  escapeHtml
} from "../src/services/emailTemplates";

type TemplateChoice =
  | "connectivity"
  | "verification"
  | "login-otp"
  | "welcome"
  | "reset"
  | "password-changed"
  | "security"
  | "all";

const parseArgs = (argv: string[]) => {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--allow-production") {
      args.allowProduction = true;
    } else if (token === "--to" && argv[i + 1]) {
      args.to = argv[i + 1];
      i += 1;
    } else if (token === "--template" && argv[i + 1]) {
      args.template = argv[i + 1];
      i += 1;
    } else if (token === "--name" && argv[i + 1]) {
      args.name = argv[i + 1];
      i += 1;
    } else if (token === "--preview-dir" && argv[i + 1]) {
      args.previewDir = argv[i + 1];
      i += 1;
    }
  }
  return args;
};

const writePreviewFiles = (
  previewDir: string | undefined,
  key: string,
  rendered: { subject: string; html: string; text: string }
) => {
  if (!previewDir) return;
  fs.mkdirSync(previewDir, { recursive: true });
  const logoBuffer = getEmailLogoPngBuffer();
  if (logoBuffer) {
    fs.writeFileSync(path.join(previewDir, EMAIL_LOGO_FILENAME), logoBuffer);
  }
  const previewHtml = logoBuffer
    ? rendered.html.split(EMAIL_LOGO_CID_SRC).join(`./${EMAIL_LOGO_FILENAME}`)
    : rendered.html;
  fs.writeFileSync(path.join(previewDir, `${key}.html`), previewHtml, "utf8");
  fs.writeFileSync(path.join(previewDir, `${key}.txt`), `${rendered.subject}\n\n${rendered.text}`, "utf8");
};

const run = async () => {
  const args = parseArgs(process.argv.slice(2));
  const to = (typeof args.to === "string" ? args.to : process.env.TEST_EMAIL_TO)?.trim().toLowerCase();
  const template = (typeof args.template === "string" ? args.template : "connectivity") as TemplateChoice;
  const recipientName = typeof args.name === "string" ? args.name : "Upwrite Developer";
  const dryRun = Boolean(args.dryRun);
  const previewDir = typeof args.previewDir === "string" ? path.resolve(process.cwd(), args.previewDir) : undefined;

  if (process.env.NODE_ENV === "production" && !args.allowProduction) {
    console.error("Refusing to run developer email test script in NODE_ENV=production without --allow-production.");
    process.exit(1);
  }

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    console.error(
      "Usage: npm run email:test -- --to <recipient@example.com> [--template connectivity|verification|login-otp|welcome|reset|password-changed|security|all] [--dry-run] [--preview-dir <dir>]"
    );
    process.exit(1);
  }

  const previewIndex: Array<{ key: string; subject: string }> = [];

  const samples: Array<{ key: Exclude<TemplateChoice, "all">; run: () => Promise<void> }> = [
    {
      key: "connectivity",
      run: async () => {
        const rendered = buildWelcomeEmail({ name: recipientName, username: "dev_check", appUrl: emailConfig.appUrl });
        const subject = "Upwrite Resend connectivity check";
        writePreviewFiles(previewDir, "connectivity", { ...rendered, subject });
        previewIndex.push({ key: "connectivity", subject });
        if (dryRun) {
          console.log(
            `[dry-run] connectivity -> subject="${subject}", htmlBytes=${rendered.html.length}, textBytes=${rendered.text.length}`
          );
          return;
        }
        const res = await emailService.sendEmail({
          to,
          subject,
          html: rendered.html,
          text: rendered.text,
          category: "dev_test",
          idempotencyKey: `dev-connectivity:${to}:${Date.now()}`
        });
        console.log(`[accepted] connectivity -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "verification",
      run: async () => {
        const rendered = buildVerificationOtpEmail({
          name: recipientName,
          otp: "482913",
          expiresMinutes: 15
        });
        writePreviewFiles(previewDir, "verification", rendered);
        previewIndex.push({ key: "verification", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] verification -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendVerificationOtp({
          to,
          name: recipientName,
          otp: "482913",
          expiresMinutes: 15,
          tokenId: `dev-${Date.now()}`
        });
        console.log(`[accepted] verification -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "login-otp",
      run: async () => {
        const now = new Date();
        const rendered = buildEmailLoginOtpEmail({
          name: recipientName,
          otp: "739204",
          expiresMinutes: 10,
          requestedAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows"
        });
        writePreviewFiles(previewDir, "login-otp", rendered);
        previewIndex.push({ key: "login-otp", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] login-otp -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendEmailLoginOtp({
          to,
          name: recipientName,
          otp: "739204",
          expiresMinutes: 10,
          tokenId: `dev-${Date.now()}`,
          requestedAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows"
        });
        console.log(`[accepted] login-otp -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "welcome",
      run: async () => {
        const rendered = buildWelcomeEmail({
          name: recipientName,
          username: "dev_writer",
          appUrl: emailConfig.appUrl
        });
        writePreviewFiles(previewDir, "welcome", rendered);
        previewIndex.push({ key: "welcome", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] welcome -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendWelcomeEmail({
          to,
          userId: `dev-${Date.now()}`,
          name: recipientName,
          username: "dev_writer"
        });
        console.log(`[accepted] welcome -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "reset",
      run: async () => {
        const resetUrl = `${emailConfig.appUrl}/reset-password?token=dev_sample_token_0123456789abcdef`;
        const rendered = buildPasswordResetEmail({
          name: recipientName,
          resetUrl,
          expiresMinutes: 30,
          appUrl: emailConfig.appUrl
        });
        writePreviewFiles(previewDir, "reset", rendered);
        previewIndex.push({ key: "reset", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] reset -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendPasswordResetEmail({
          to,
          name: recipientName,
          resetUrl,
          expiresMinutes: 30,
          tokenId: `dev-${Date.now()}`
        });
        console.log(`[accepted] reset -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "password-changed",
      run: async () => {
        const now = new Date();
        const rendered = buildPasswordChangedEmail({
          name: recipientName,
          changedAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows",
          appUrl: emailConfig.appUrl
        });
        writePreviewFiles(previewDir, "password-changed", rendered);
        previewIndex.push({ key: "password-changed", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] password-changed -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendPasswordChangedEmail({
          to,
          userId: "dev-user",
          name: recipientName,
          changedAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows",
          eventId: `dev-${Date.now()}`
        });
        console.log(`[accepted] password-changed -> emailId=${res.id} attempts=${res.attempts}`);
      }
    },
    {
      key: "security",
      run: async () => {
        const now = new Date();
        const rendered = buildSecurityNotificationEmail({
          name: recipientName,
          subject: "Two-factor authentication enabled on Upwrite",
          heading: "Two-factor authentication enabled",
          summary: "Authenticator app 2FA protection was enabled on your Upwrite account.",
          occurredAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows",
          appUrl: emailConfig.appUrl
        });
        writePreviewFiles(previewDir, "security", rendered);
        previewIndex.push({ key: "security", subject: rendered.subject });
        if (dryRun) {
          console.log(`[dry-run] security -> subject="${rendered.subject}", htmlBytes=${rendered.html.length}`);
          return;
        }
        const res = await emailService.sendSecurityNotificationEmail({
          to,
          userId: "dev-user",
          eventId: `dev-${Date.now()}`,
          name: recipientName,
          subject: "Two-factor authentication enabled on Upwrite",
          heading: "Two-factor authentication enabled",
          summary: "Authenticator app 2FA protection was enabled on your Upwrite account.",
          occurredAt: now,
          device: "Desktop device",
          browser: "Chrome 132.0",
          os: "Windows"
        });
        console.log(`[accepted] security -> emailId=${res.id} attempts=${res.attempts}`);
      }
    }
  ];

  const selected = template === "all" ? samples : samples.filter((item) => item.key === template);
  if (!selected.length) {
    console.error(
      `Unknown template "${template}". Choose: connectivity, verification, login-otp, welcome, reset, password-changed, security, all`
    );
    process.exit(1);
  }

  console.log(
    `Testing Upwrite Resend pipeline (dryRun=${dryRun}, from=${emailConfig.from}, brand=${emailConfig.publicBrandUrl}, configured=${emailConfig.isConfigured})`
  );
  for (const item of selected) {
    await item.run();
  }

  if (previewDir && previewIndex.length) {
    const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Upwrite Email Previews</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; background: #0d0f0e; color: #eef2f0; margin: 0; padding: 32px; }
    h1 { font-size: 22px; margin: 0 0 8px; }
    p { color: #94a09b; margin: 0 0 24px; font-size: 14px; }
    .grid { display: grid; gap: 12px; max-width: 720px; }
    a { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; background: #141716; border: 1px solid #232927; border-radius: 10px; color: #eef2f0; text-decoration: none; }
    a:hover { border-color: #45b28d; }
    span.tag { font-size: 12px; color: #63c7a5; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; }
  </style>
</head>
<body>
  <h1>Upwrite Transactional Email Previews</h1>
  <p>Generated locally from server/src/services/emailTemplates.ts</p>
  <div class="grid">
    ${previewIndex
      .map(
        (item) =>
          `<a href="./${escapeHtml(item.key)}.html"><span>${escapeHtml(item.subject)}</span><span class="tag">${escapeHtml(
            item.key
          )}</span></a>`
      )
      .join("\n")}
  </div>
</body>
</html>`;
    fs.writeFileSync(path.join(previewDir, "index.html"), indexHtml, "utf8");
    console.log(`Previews written to ${previewDir}`);
  }

  console.log("Done. Note: Resend API acceptance means the email was queued, not yet inbox-delivered.");
};

run().catch((error) => {
  console.error("Email test script failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
