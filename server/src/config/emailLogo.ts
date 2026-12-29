import fs from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";

export const EMAIL_LOGO_CID = "upwrite-logo";
export const EMAIL_LOGO_CID_SRC = `cid:${EMAIL_LOGO_CID}`;
export const EMAIL_LOGO_FILENAME = "upwrite-email-logo.png";

let cachedLogoBuffer: Buffer | null | undefined;

export const renderEmailLogoPngFromSvg = (width = 96): Buffer | null => {
  const publicCandidates = [
    path.resolve(process.cwd(), "../client/public"),
    path.resolve(__dirname, "../../../client/public"),
    path.resolve(process.cwd(), "client/public")
  ];

  for (const publicDir of publicCandidates) {
    const svgPath = path.join(publicDir, "favicon.svg");
    const pngPath = path.join(publicDir, "UPWRITE logo.png");
    if (!fs.existsSync(svgPath) || !fs.existsSync(pngPath)) {
      continue;
    }

    const svgRaw = fs.readFileSync(svgPath, "utf8");
    const logoPng = fs.readFileSync(pngPath);
    const logoDataUri = `data:image/png;base64,${logoPng.toString("base64")}`;
    const svgWithInlinedAsset = svgRaw.replace("/UPWRITE logo.png", logoDataUri);
    const rendered = new Resvg(svgWithInlinedAsset, {
      fitTo: { mode: "width", value: width }
    }).render();
    return Buffer.from(rendered.asPng());
  }

  return null;
};

export const getEmailLogoPngBuffer = (): Buffer | null => {
  if (cachedLogoBuffer !== undefined) {
    return cachedLogoBuffer;
  }

  const assetCandidates = [
    path.resolve(process.cwd(), "assets", EMAIL_LOGO_FILENAME),
    path.resolve(__dirname, "../../assets", EMAIL_LOGO_FILENAME),
    path.resolve(process.cwd(), "server/assets", EMAIL_LOGO_FILENAME)
  ];

  for (const assetPath of assetCandidates) {
    try {
      if (fs.existsSync(assetPath)) {
        cachedLogoBuffer = fs.readFileSync(assetPath);
        return cachedLogoBuffer;
      }
    } catch {
      // Try next candidate path.
    }
  }

  try {
    cachedLogoBuffer = renderEmailLogoPngFromSvg(96);
    return cachedLogoBuffer;
  } catch (error) {
    console.warn("[email] Unable to load or render Upwrite email logo", {
      reason: error instanceof Error ? error.message : "Unknown error"
    });
    cachedLogoBuffer = null;
    return null;
  }
};
