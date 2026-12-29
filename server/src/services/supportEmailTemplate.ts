import sanitizeHtml from "sanitize-html";
import { EMAIL_LOGO_CID_SRC } from "../config/emailLogo";
import { escapeHtml, PUBLIC_BRAND_URL, sanitizeUrl } from "./emailTemplates";

const MAX_SUPPORT_HTML_CHARS = 120_000;
const MAX_SUPPORT_TEXT_CHARS = 60_000;

export const stripHeaderControlChars = (value: string): string =>
  value.replace(/[\r\n\0]+/g, " ").replace(/\s+/g, " ").trim();

export const sanitizeSupportOutboundHtml = (rawHtml?: string | null): string => {
  if (!rawHtml) return "";
  const clipped = rawHtml.slice(0, MAX_SUPPORT_HTML_CHARS);
  return sanitizeHtml(clipped, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "blockquote", "code", "pre", "a"],
    allowedAttributes: {
      a: ["href", "target", "rel"]
    },
    allowedSchemes: ["https", "http", "mailto"],
    transformTags: {
      a: (_tagName, attribs) => ({
        tagName: "a",
        attribs: {
          href: sanitizeUrl(attribs.href || PUBLIC_BRAND_URL),
          target: "_blank",
          rel: "noopener noreferrer nofollow"
        }
      })
    },
    disallowedTagsMode: "discard"
  }).trim();
};

export const htmlToPlainText = (html: string): string => {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|blockquote|pre)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, "$2 ($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_SUPPORT_TEXT_CHARS);
};

export const plainTextToSafeHtml = (text: string): string => {
  const paragraphs = text
    .trim()
    .slice(0, MAX_SUPPORT_TEXT_CHARS)
    .split(/\n{2,}/)
    .filter(Boolean);
  if (!paragraphs.length) return "<p></p>";
  return paragraphs
    .map((p) => `<p style="margin:0 0 14px;">${escapeHtml(p).replace(/\n/g, "<br />")}</p>`)
    .join("");
};

export interface RenderSupportEmailInput {
  senderName: string;
  senderEmail: string;
  subject: string;
  htmlBody?: string;
  textBody?: string;
  ticketReference?: string;
}

export const renderSupportEmail = (input: RenderSupportEmailInput) => {
  const safeSubject = stripHeaderControlChars(input.subject).slice(0, 500) || "(no subject)";
  const sanitizedBodyHtml = sanitizeSupportOutboundHtml(input.htmlBody);
  const resolvedText = (input.textBody ?? "").trim().slice(0, MAX_SUPPORT_TEXT_CHARS) || htmlToPlainText(sanitizedBodyHtml);
  const bodyHtml = sanitizedBodyHtml || plainTextToSafeHtml(resolvedText);

  const styledBodyHtml = bodyHtml
    .replace(/<p>/g, '<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#1b211f;">')
    .replace(/<ul>/g, '<ul style="margin:0 0 14px;padding-left:20px;font-size:15px;line-height:1.65;color:#1b211f;">')
    .replace(/<ol>/g, '<ol style="margin:0 0 14px;padding-left:20px;font-size:15px;line-height:1.65;color:#1b211f;">')
    .replace(/<blockquote>/g, '<blockquote style="margin:14px 0;padding:10px 14px;border-left:3px solid #246b53;background-color:#f4f7f5;color:#3d4743;">')
    .replace(/<a /g, '<a style="color:#246b53;text-decoration:underline;" ');

  const ticketLine = input.ticketReference
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background-color:#eef1ef;border:1px solid #dfe4e1;font-size:11px;font-weight:600;color:#56615d;">${escapeHtml(input.ticketReference)}</span>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(safeSubject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f6f7f6;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1b211f;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f6f7f6;padding:24px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e4e8e6;border-radius:12px;">
            <tr>
              <td style="padding:20px 26px 16px;border-bottom:1px solid #edf0ee;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <img src="${escapeHtml(EMAIL_LOGO_CID_SRC)}" alt="Upwrite" width="28" height="28" style="display:inline-block;vertical-align:middle;width:28px;height:28px;border-radius:7px;background-color:#0f1020;" />
                      <span style="display:inline-block;vertical-align:middle;margin-left:9px;font-size:15px;font-weight:600;letter-spacing:-0.02em;color:#121615;">${escapeHtml(input.senderName)}</span>
                      ${ticketLine}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 26px 20px;font-size:15px;line-height:1.65;color:#1b211f;">
                ${styledBodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:14px 26px 20px;border-top:1px solid #edf0ee;font-size:12px;line-height:1.5;color:#68736f;">
                Reply directly to this email to continue the conversation with ${escapeHtml(input.senderName)} (${escapeHtml(input.senderEmail)}).
                <br />
                <a href="${escapeHtml(PUBLIC_BRAND_URL)}" style="color:#246b53;text-decoration:none;">upwrite.dev</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const footerText = `\n\n---\nReply directly to continue this conversation (${input.senderEmail}).\n${PUBLIC_BRAND_URL}`;

  return {
    subject: safeSubject,
    sanitizedBodyHtml: bodyHtml,
    html,
    text: `${resolvedText}${footerText}`.trim()
  };
};
