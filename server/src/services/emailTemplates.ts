import { ContactSubmissionType, type ContactSubmission } from "../models/ContactSubmission";
import { EMAIL_LOGO_CID, EMAIL_LOGO_CID_SRC } from "../config/emailLogo";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const PUBLIC_BRAND_URL = "https://upwrite.dev";
export const PUBLIC_LOGO_URL = `${PUBLIC_BRAND_URL}/icon-192.png`;
export { EMAIL_LOGO_CID, EMAIL_LOGO_CID_SRC };

export const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const sanitizeUrl = (rawUrl: string, fallback = PUBLIC_BRAND_URL): string => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to safe public brand URL.
  }
  return fallback;
};

const formatUtcTimestamp = (date: Date): string =>
  date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC"
  }) + " UTC";

const normalizeAppUrl = (appUrl?: string): string => {
  const candidate = (appUrl || PUBLIC_BRAND_URL).trim().replace(/\/+$/, "");
  return sanitizeUrl(candidate, PUBLIC_BRAND_URL).replace(/\/+$/, "");
};

const brandHeaderBar = (categoryTag: string, logoSrc: string = EMAIL_LOGO_CID_SRC): string => `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td style="vertical-align:middle;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td style="vertical-align:middle;padding-right:11px;">
              <img
                src="${escapeHtml(logoSrc)}"
                alt="Upwrite"
                width="36"
                height="36"
                style="display:block;width:36px;height:36px;border-radius:9px;background-color:#0f1020;border:1px solid #232927;color:#ffffff;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;font-weight:700;line-height:36px;text-align:center;"
              />
            </td>
            <td style="vertical-align:middle;">
              <span style="font-size:18px;font-weight:600;letter-spacing:-0.02em;color:#121615;" class="uw-ink">Upwrite</span>
            </td>
          </tr>
        </table>
      </td>
      <td align="right" style="vertical-align:middle;">
        <span class="uw-pill uw-muted" style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#eef1ef;border:1px solid #dfe4e1;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#56615d;">
          ${escapeHtml(categoryTag)}
        </span>
      </td>
    </tr>
  </table>
`;

export const emailButton = ({ label, href }: { label: string; href: string }): string => {
  const safeHref = escapeHtml(sanitizeUrl(href));
  const safeLabel = escapeHtml(label);
  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:26px 0 6px;">
      <tr>
        <td align="center" bgcolor="#246b53" class="uw-btn" style="border-radius:8px;background-color:#246b53;">
          <!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${safeHref}" style="height:44px;v-text-anchor:middle;width:236px;" arcsize="18%" stroke="f" fillcolor="#246b53">
            <w:anchorlock/>
            <center style="color:#ffffff;font-family:Segoe UI,Arial,sans-serif;font-size:14px;font-weight:600;">${safeLabel}</center>
          </v:roundrect>
          <![endif]-->
          <!--[if !mso]><!-->
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;font-weight:600;line-height:1.25;color:#ffffff;text-decoration:none;border-radius:8px;" class="uw-btn-link">
            ${safeLabel}
          </a>
          <!--<![endif]-->
        </td>
      </tr>
    </table>
  `;
};

export const emailOtpBlock = ({
  code,
  expiresMinutes,
  label = "One-time passcode"
}: {
  code: string;
  expiresMinutes: number;
  label?: string;
}): string => `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
    <tr>
      <td align="center" class="uw-subtle uw-otp-box" style="background-color:#eef1ef;border:1px solid #dfe4e1;border-top:2px solid #246b53;border-radius:12px;padding:24px 20px;">
        <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#21634d;" class="uw-accent">
          ${escapeHtml(label)}
        </p>
        <p style="margin:0;font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:0.28em;line-height:1.2;color:#121615;user-select:all;-webkit-user-select:all;" class="uw-ink">
          ${escapeHtml(code)}
        </p>
        <p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#56615d;" class="uw-muted">
          Valid for ${escapeHtml(expiresMinutes)} minutes &middot; Single use only
        </p>
      </td>
    </tr>
  </table>
`;

export const emailSecurityNotice = ({
  title,
  body,
  tone = "info"
}: {
  title: string;
  body: string;
  tone?: "info" | "warning";
}): string => {
  const border = tone === "warning" ? "#b45309" : "#86c5ae";
  const bg = tone === "warning" ? "#faf6ef" : "#ebf5f1";
  const titleColor = tone === "warning" ? "#92400e" : "#21634d";
  const cls = tone === "warning" ? "uw-notice-warn" : "uw-notice-info";

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 0;">
      <tr>
        <td class="${cls}" style="background-color:${bg};border-left:3px solid ${border};border-radius:8px;padding:15px 18px;">
          <p class="${tone === "warning" ? "uw-notice-warn-title" : "uw-accent"}" style="margin:0 0 5px;font-size:13px;font-weight:600;color:${titleColor};">
            ${escapeHtml(title)}
          </p>
          <p class="uw-secondary" style="margin:0;font-size:13.5px;line-height:1.65;color:#3d4643;">
            ${escapeHtml(body)}
          </p>
        </td>
      </tr>
    </table>
  `;
};

export const emailMetaTable = (rows: Array<[string, unknown]>): string => {
  const visibleRows = rows.filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "");
  if (!visibleRows.length) return "";

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;border-top:1px solid #dfe4e1;" class="uw-border-top">
      ${visibleRows
        .map(
          ([label, value]) => `
        <tr>
          <td style="padding:11px 14px 11px 0;border-bottom:1px solid #dfe4e1;width:144px;vertical-align:top;font-size:12.5px;font-weight:600;color:#56615d;" class="uw-muted uw-border-bottom">
            ${escapeHtml(label)}
          </td>
          <td style="padding:11px 0;border-bottom:1px solid #dfe4e1;vertical-align:top;font-size:13.5px;line-height:1.6;color:#121615;word-break:break-word;" class="uw-ink uw-border-bottom">
            ${escapeHtml(value)}
          </td>
        </tr>`
        )
        .join("")}
    </table>
  `;
};

export const emailLayout = ({
  title,
  preheader,
  categoryTag,
  eyebrow,
  heading,
  bodyHtml,
  footerNote
}: {
  title: string;
  preheader: string;
  categoryTag: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  footerNote?: string;
}): string => {
  const year = new Date().getUTCFullYear();
  const brandDomainLabel = PUBLIC_BRAND_URL.replace(/^https?:\/\//, "");

  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${escapeHtml(title)}</title>
    <style>
      @media (prefers-color-scheme: dark) {
        body, .uw-canvas { background-color: #0d0f0e !important; color: #eef2f0 !important; }
        .uw-card { background-color: #141716 !important; border-color: #232927 !important; }
        .uw-subtle { background-color: #1a1e1d !important; border-color: #29332e !important; }
        .uw-otp-box { border-top-color: #45b28d !important; }
        .uw-pill { background-color: #1a1e1d !important; border-color: #232927 !important; }
        .uw-ink { color: #eef2f0 !important; }
        .uw-secondary { color: #b8c2be !important; }
        .uw-muted { color: #94a09b !important; }
        .uw-accent { color: #63c7a5 !important; }
        .uw-border-top { border-top-color: #232927 !important; }
        .uw-border-bottom { border-bottom-color: #232927 !important; }
        .uw-btn { background-color: #45b28d !important; }
        .uw-btn-link { color: #081712 !important; }
        .uw-notice-info { background-color: #172923 !important; border-left-color: #45b28d !important; }
        .uw-notice-warn { background-color: #261b08 !important; border-left-color: #f59e0b !important; }
        .uw-notice-warn-title { color: #fcd34d !important; }
      }
      [data-ogsc] .uw-canvas { background-color: #0d0f0e !important; }
      [data-ogsc] .uw-card { background-color: #141716 !important; border-color: #232927 !important; }
      [data-ogsc] .uw-subtle { background-color: #1a1e1d !important; border-color: #29332e !important; }
      [data-ogsc] .uw-ink { color: #eef2f0 !important; }
      [data-ogsc] .uw-secondary { color: #b8c2be !important; }
      [data-ogsc] .uw-muted { color: #94a09b !important; }
      [data-ogsc] .uw-accent { color: #63c7a5 !important; }
      @media only screen and (max-width: 620px) {
        .uw-outer { padding: 20px 12px !important; }
        .uw-pad { padding-left: 22px !important; padding-right: 22px !important; }
        .uw-header-pad { padding: 24px 22px 20px !important; }
        .uw-body-pad { padding: 26px 22px !important; }
        .uw-heading { font-size: 22px !important; }
      }
    </style>
  </head>
  <body class="uw-canvas" style="margin:0;padding:0;background-color:#f6f7f6;color:#121615;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      ${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="uw-canvas uw-outer" style="background-color:#f6f7f6;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="uw-card" style="max-width:580px;background-color:#ffffff;border:1px solid #dfe4e1;border-radius:14px;overflow:hidden;">
            <tr>
              <td class="uw-header-pad uw-border-bottom" style="padding:28px 36px 24px;border-bottom:1px solid #dfe4e1;">
                ${brandHeaderBar(categoryTag)}
                <p class="uw-accent" style="margin:24px 0 6px;font-size:11px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#21634d;">
                  ${escapeHtml(eyebrow)}
                </p>
                <h1 class="uw-heading uw-ink" style="margin:0;font-size:26px;font-weight:600;line-height:1.25;letter-spacing:-0.022em;color:#121615;">
                  ${escapeHtml(heading)}
                </h1>
              </td>
            </tr>
            <tr>
              <td class="uw-body-pad" style="padding:30px 36px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td class="uw-pad uw-border-top uw-subtle" style="padding:22px 36px;background-color:#eef1ef;border-top:1px solid #dfe4e1;">
                <p class="uw-muted" style="margin:0 0 8px;font-size:12.5px;line-height:1.65;color:#56615d;">
                  ${escapeHtml(
                    footerNote ??
                      "Upwrite is a calmer place to read deeply, capture what matters, and publish your thinking."
                  )}
                </p>
                <p class="uw-muted" style="margin:0;font-size:11.5px;line-height:1.55;color:#56615d;">
                  &copy; ${year} Upwrite &middot; <a href="${escapeHtml(PUBLIC_BRAND_URL)}" style="color:#21634d;text-decoration:none;font-weight:600;" class="uw-accent">${escapeHtml(brandDomainLabel)}</a> &middot; Automated transactional email
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

export const buildVerificationOtpEmail = ({
  name,
  otp,
  expiresMinutes
}: {
  name?: string;
  otp: string;
  expiresMinutes: number;
  appUrl?: string;
}): RenderedEmail => {
  const greetingName = name?.trim() || "there";
  const subject = `${otp} is your Upwrite verification code`;

  const html = emailLayout({
    title: "Verify your Upwrite email",
    preheader: `Enter ${otp} in Upwrite to confirm your email address. Valid for ${expiresMinutes} minutes.`,
    categoryTag: "Verification",
    eyebrow: "Account activation",
    heading: "Confirm your email address",
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">
        Enter the verification code below in Upwrite to confirm ownership of your email address and activate your workspace.
      </p>
      ${emailOtpBlock({ code: otp, expiresMinutes, label: "Email verification code" })}
      ${emailSecurityNotice({
        title: "Keep this code private",
        body: "Upwrite will never ask you for this code over chat, phone, or social media. If you did not create an Upwrite account, you can safely ignore this email."
      })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    "Enter this verification code in Upwrite to confirm your email address:",
    "",
    `    ${otp}`,
    "",
    `Valid for ${expiresMinutes} minutes · Single use only.`,
    "",
    "Security notice: Never share this code with anyone. If you did not sign up for Upwrite, ignore this email.",
    "",
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ].join("\n");

  return { subject, html, text };
};

export const buildEmailLoginOtpEmail = ({
  name,
  otp,
  expiresMinutes,
  requestedAt,
  device,
  browser,
  os
}: {
  name?: string;
  otp: string;
  expiresMinutes: number;
  requestedAt: Date;
  device?: string;
  browser?: string;
  os?: string;
}): RenderedEmail => {
  const greetingName = name?.trim() || "there";
  const timeText = formatUtcTimestamp(requestedAt);
  const subject = `${otp} is your Upwrite sign-in code`;

  const html = emailLayout({
    title: "Sign in to Upwrite",
    preheader: `Use code ${otp} to sign in to Upwrite. Valid for ${expiresMinutes} minutes.`,
    categoryTag: "Sign-in",
    eyebrow: "Passwordless access",
    heading: "Your sign-in code",
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">
        Enter the one-time code below on the Upwrite login screen to continue to your account. If two-factor authentication is enabled on your account, you will also be asked for your authenticator code.
      </p>
      ${emailOtpBlock({ code: otp, expiresMinutes, label: "Sign-in code" })}
      ${emailMetaTable([
        ["Requested", timeText],
        ["Device", device],
        ["Browser", browser],
        ["Operating system", os]
      ])}
      ${emailSecurityNotice({
        title: "Didn't try to sign in?",
        body: "Never share this code with anyone. If you did not request a sign-in code, you can ignore this email safely—no access is granted without entering this code.",
        tone: "warning"
      })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    "Enter this one-time code on Upwrite to sign in to your account:",
    "",
    `    ${otp}`,
    "",
    `Valid for ${expiresMinutes} minutes · Single use only.`,
    `Requested: ${timeText}`,
    device ? `Device: ${device}` : "",
    browser ? `Browser: ${browser}` : "",
    os ? `Operating system: ${os}` : "",
    "",
    "If you did not request this sign-in code, you can safely ignore this email.",
    "",
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
};

export const buildWelcomeEmail = ({
  name,
  username,
  appUrl
}: {
  name?: string;
  username?: string;
  appUrl?: string;
}): RenderedEmail => {
  const baseUrl = normalizeAppUrl(appUrl);
  const greetingName = name?.trim() || username?.trim() || "writer";
  const handleNote = username ? `Your profile @${username} is verified and ready.` : "Your Upwrite workspace is verified and ready.";
  const subject = "Welcome to Upwrite — turn reading into lasting thinking";

  const html = emailLayout({
    title: "Welcome to Upwrite",
    preheader: "Your Upwrite account is verified. Start reading with intent, capturing highlights, and publishing.",
    categoryTag: "Welcome",
    eyebrow: "Knowledge-first social",
    heading: "Welcome to Upwrite",
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0 0 18px;font-size:15.5px;line-height:1.68;color:#3d4643;">
        ${escapeHtml(handleNote)} Upwrite is designed to help you turn focused reading into structured notes, synthesis, and a public body of knowledge.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="uw-subtle" style="margin:20px 0;background-color:#eef1ef;border:1px solid #dfe4e1;border-radius:12px;">
        <tr>
          <td style="padding:20px 22px;">
            <p class="uw-accent" style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#21634d;">
              Three calm habits to begin
            </p>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td style="padding:0 0 10px;font-size:14.5px;line-height:1.6;color:#121615;" class="uw-ink">
                  <strong>1. Read with intent</strong><br />
                  <span style="color:#3d4643;" class="uw-secondary">Highlight passages and save key insights in your personal notebook.</span>
                </td>
              </tr>
              <tr>
                <td style="padding:0 0 10px;font-size:14.5px;line-height:1.6;color:#121615;" class="uw-ink">
                  <strong>2. Capture what matters</strong><br />
                  <span style="color:#3d4643;" class="uw-secondary">Connect highlights into Synthesis drafts and spaced-repetition flashcards.</span>
                </td>
              </tr>
              <tr>
                <td style="padding:0;font-size:14.5px;line-height:1.6;color:#121615;" class="uw-ink">
                  <strong>3. Publish your thinking</strong><br />
                  <span style="color:#3d4643;" class="uw-secondary">Share essays and learning logs so your profile reflects real work.</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      ${emailButton({ label: "Open your workspace", href: `${baseUrl}/` })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    `Welcome to Upwrite. ${handleNote}`,
    "",
    "Upwrite helps you turn focused reading into structured notes, synthesis, and a public body of knowledge:",
    "1. Read with intent — highlight passages and keep notes while reading.",
    "2. Capture what matters — synthesize ideas and review with flashcards.",
    "3. Publish your thinking — write essays and learning logs.",
    "",
    `Open your workspace: ${baseUrl}/`,
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ].join("\n");

  return { subject, html, text };
};

export const buildPasswordResetEmail = ({
  name,
  resetUrl,
  expiresMinutes,
  appUrl
}: {
  name?: string;
  resetUrl: string;
  expiresMinutes: number;
  appUrl?: string;
}): RenderedEmail => {
  const baseUrl = normalizeAppUrl(appUrl);
  const safeResetUrl = sanitizeUrl(resetUrl, `${baseUrl}/reset-password`);
  const greetingName = name?.trim() || "there";
  const subject = "Reset your Upwrite password";

  const html = emailLayout({
    title: "Reset your Upwrite password",
    preheader: `Use this single-use link to choose a new Upwrite password. Expires in ${expiresMinutes} minutes.`,
    categoryTag: "Recovery",
    eyebrow: "Account recovery",
    heading: "Reset your password",
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0 0 6px;font-size:15.5px;line-height:1.68;color:#3d4643;">
        We received a request to reset the password for your Upwrite account. Use the button below to choose a new password.
      </p>
      ${emailButton({ label: "Choose a new password", href: safeResetUrl })}
      <p class="uw-muted" style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#56615d;">
        This link expires in ${escapeHtml(expiresMinutes)} minutes and is invalidated immediately after use. Completing a reset signs out all active sessions.
      </p>
      <p class="uw-muted" style="margin:14px 0 0;font-size:12.5px;line-height:1.6;color:#56615d;word-break:break-all;">
        Button not working? Copy and open this URL:<br />
        <a href="${escapeHtml(safeResetUrl)}" style="color:#21634d;text-decoration:underline;" class="uw-accent">${escapeHtml(safeResetUrl)}</a>
      </p>
      ${emailSecurityNotice({
        title: "Didn't request a password reset?",
        body: "You can ignore this email safely—your current password has not changed. Review active sessions in Security settings if anything looks unfamiliar.",
        tone: "warning"
      })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    "We received a request to reset your Upwrite password.",
    "",
    `Reset your password (expires in ${expiresMinutes} minutes, single use):`,
    safeResetUrl,
    "",
    "Resetting your password signs out all active sessions.",
    "If you did not request this reset, you can safely ignore this email.",
    "",
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ].join("\n");

  return { subject, html, text };
};

export const buildPasswordChangedEmail = ({
  name,
  changedAt,
  device,
  browser,
  os,
  ipAddress,
  appUrl
}: {
  name?: string;
  changedAt: Date;
  device?: string;
  browser?: string;
  os?: string;
  ipAddress?: string;
  appUrl?: string;
}): RenderedEmail => {
  const baseUrl = normalizeAppUrl(appUrl);
  const greetingName = name?.trim() || "there";
  const timeText = formatUtcTimestamp(changedAt);
  const subject = "Your Upwrite password was changed";

  const html = emailLayout({
    title: "Upwrite password changed",
    preheader: `Your Upwrite password was updated on ${timeText} and active sessions were signed out.`,
    categoryTag: "Security",
    eyebrow: "Security confirmation",
    heading: "Your password was updated",
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">
        This confirms that your Upwrite account password was updated. All existing refresh sessions have been revoked so other devices must sign in again.
      </p>
      ${emailMetaTable([
        ["Time", timeText],
        ["Device", device],
        ["Browser", browser],
        ["Operating system", os],
        ["IP address", ipAddress]
      ])}
      ${emailButton({ label: "Review security settings", href: `${baseUrl}/settings/profile?tab=security` })}
      ${emailSecurityNotice({
        title: "Wasn't this you?",
        body: "Use Forgot Password immediately to regain access, review active sessions, and enable authenticator two-factor protection.",
        tone: "warning"
      })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    "Your Upwrite account password was changed and existing sessions were signed out.",
    `Time: ${timeText}`,
    device ? `Device: ${device}` : "",
    browser ? `Browser: ${browser}` : "",
    os ? `Operating system: ${os}` : "",
    ipAddress ? `IP address: ${ipAddress}` : "",
    "",
    `If you did not make this change, reset your password immediately at ${baseUrl}/forgot-password`,
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
};

export const buildSecurityNotificationEmail = ({
  name,
  subject,
  heading,
  summary,
  occurredAt,
  device,
  browser,
  os,
  ipAddress,
  details,
  actionLabel = "Review security settings",
  actionPath = "/settings/profile?tab=security",
  tone = "info",
  appUrl
}: {
  name?: string;
  subject: string;
  heading: string;
  summary: string;
  occurredAt: Date;
  device?: string;
  browser?: string;
  os?: string;
  ipAddress?: string;
  details?: Array<[string, unknown]>;
  actionLabel?: string;
  actionPath?: string;
  tone?: "info" | "warning";
  appUrl?: string;
}): RenderedEmail => {
  const baseUrl = normalizeAppUrl(appUrl);
  const greetingName = name?.trim() || "there";
  const timeText = formatUtcTimestamp(occurredAt);
  const actionUrl = `${baseUrl}${actionPath.startsWith("/") ? actionPath : `/${actionPath}`}`;

  const html = emailLayout({
    title: subject,
    preheader: `${summary} (${timeText})`,
    categoryTag: "Security",
    eyebrow: "Account protection",
    heading,
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(greetingName)},</p>
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">
        ${escapeHtml(summary)}
      </p>
      ${emailMetaTable([
        ["Time", timeText],
        ...(details ?? []),
        ["Device", device],
        ["Browser", browser],
        ["Operating system", os],
        ["IP address", ipAddress]
      ])}
      ${emailButton({ label: actionLabel, href: actionUrl })}
      ${emailSecurityNotice({
        title: "Need to take action?",
        body: "Open Security settings to review active sessions, revoke unrecognized browsers, or update your password.",
        tone
      })}
    `
  });

  const text = [
    `Hi ${greetingName},`,
    "",
    summary,
    `Time: ${timeText}`,
    ...(details ?? [])
      .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "")
      .map(([label, value]) => `${label}: ${String(value)}`),
    device ? `Device: ${device}` : "",
    browser ? `Browser: ${browser}` : "",
    os ? `Operating system: ${os}` : "",
    ipAddress ? `IP address: ${ipAddress}` : "",
    "",
    `Review security settings: ${actionUrl}`,
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
};

export type SubmissionDocument = ContactSubmission & { _id: unknown; createdAt?: Date; updatedAt?: Date };

const labelByType: Record<ContactSubmissionType, string> = {
  [ContactSubmissionType.BUG_REPORT]: "Bug Report",
  [ContactSubmissionType.FEATURE_REQUEST]: "Feature Request",
  [ContactSubmissionType.GENERAL_FEEDBACK]: "General Feedback",
  [ContactSubmissionType.SUPPORT_REQUEST]: "Support Request",
  [ContactSubmissionType.CREATOR_CONTACT]: "Contact Creator"
};

const userSubjectByType: Record<ContactSubmissionType, string> = {
  [ContactSubmissionType.BUG_REPORT]: "We received your Upwrite bug report",
  [ContactSubmissionType.FEATURE_REQUEST]: "Thanks for suggesting an Upwrite feature",
  [ContactSubmissionType.GENERAL_FEEDBACK]: "Thanks for sharing feedback with Upwrite",
  [ContactSubmissionType.SUPPORT_REQUEST]: "We received your Upwrite support request",
  [ContactSubmissionType.CREATOR_CONTACT]: "Your message to Upwrite was received"
};

const introByType: Record<ContactSubmissionType, string> = {
  [ContactSubmissionType.BUG_REPORT]:
    "Thanks for reporting this issue. Every clear report helps make Upwrite more reliable for everyone.",
  [ContactSubmissionType.FEATURE_REQUEST]:
    "Thanks for sharing the problem you want Upwrite to solve better. Product feedback is most useful when it starts from a real user need.",
  [ContactSubmissionType.GENERAL_FEEDBACK]:
    "Thanks for taking the time to share your experience. Thoughtful feedback helps shape Upwrite with more care.",
  [ContactSubmissionType.SUPPORT_REQUEST]:
    "Thanks for reaching out to Upwrite Support. Your request has been stored for review.",
  [ContactSubmissionType.CREATOR_CONTACT]:
    "Thanks for reaching out. Your message has been received and can be reviewed from Upwrite's support records."
};

export const buildContactConfirmationEmail = (submission: SubmissionDocument): RenderedEmail => {
  const type = submission.type as ContactSubmissionType;
  const label = labelByType[type];
  const subject = userSubjectByType[type];
  const intro = introByType[type];
  const name = submission.name?.trim() || "there";

  const html = emailLayout({
    title: subject,
    preheader: intro,
    categoryTag: "Support",
    eyebrow: label,
    heading: subject,
    bodyHtml: `
      <p class="uw-ink" style="margin:0 0 14px;font-size:15.5px;line-height:1.68;color:#121615;">Hi ${escapeHtml(name)},</p>
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">${escapeHtml(intro)}</p>
      ${emailMetaTable([
        ["Type", label],
        ["Title", submission.title],
        ["Priority", submission.priority],
        ["Status", submission.status],
        ["Reference ID", String(submission._id)]
      ])}
      <p class="uw-muted" style="margin:18px 0 0;font-size:13.5px;line-height:1.65;color:#56615d;">
        You do not need to resend this. Your submission is safely stored and can be reviewed by the Upwrite team.
      </p>
    `
  });

  const text = [
    `Hi ${name},`,
    "",
    intro,
    "",
    `Type: ${label}`,
    submission.title ? `Title: ${submission.title}` : "",
    `Priority: ${submission.priority}`,
    `Status: ${submission.status}`,
    `Reference ID: ${String(submission._id)}`,
    "",
    `Upwrite — ${PUBLIC_BRAND_URL}`
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
};

export const buildContactAdminNotificationEmail = (submission: SubmissionDocument): RenderedEmail => {
  const type = submission.type as ContactSubmissionType;
  const label = labelByType[type];
  const metadata = submission.metadata ?? {};
  const subject = `New Upwrite ${label}: ${submission.title || String(submission._id)}`;

  const rows: Array<[string, unknown]> = [
    ["Database ID", String(submission._id)],
    ["Type", label],
    ["Status", submission.status],
    ["Priority", submission.priority],
    ["Name", submission.name],
    ["Email", submission.email],
    ["Title", submission.title],
    ["Message", submission.message],
    ["Expected behavior", submission.expectedBehavior],
    ["Actual behavior", submission.actualBehavior],
    ["Expected benefit", submission.expectedBenefit],
    ["Rating", submission.satisfactionRating],
    ["Screenshot", submission.screenshot?.secureUrl ?? submission.screenshot?.url],
    ["Current route", metadata.currentRoute],
    ["Current URL", metadata.currentUrl],
    ["Browser", metadata.browser],
    ["Operating system", metadata.operatingSystem],
    ["Theme", metadata.theme],
    ["Viewport", metadata.viewport],
    ["User agent", metadata.userAgent],
    ["IP address", metadata.ipAddress],
    ["Submitted at", metadata.submittedAt?.toISOString?.() ?? metadata.submittedAt],
    ["Created at", submission.createdAt?.toISOString?.()]
  ];

  const html = emailLayout({
    title: subject,
    preheader: `A new ${label} submission arrived in Upwrite.`,
    categoryTag: "Admin",
    eyebrow: "Support record",
    heading: `New ${label}`,
    bodyHtml: `
      <p class="uw-secondary" style="margin:0;font-size:15.5px;line-height:1.68;color:#3d4643;">
        A new submission was saved in MongoDB. The database record remains the source of truth.
      </p>
      ${emailMetaTable(rows)}
    `
  });

  const text = rows
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join("\n");

  return { subject, html, text };
};
