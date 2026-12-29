import express from "express";
import { env } from "./config/env";
import apiRoutes from "./routes";
import webhookRoutes from "./routes/webhook.routes";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { applySecurityMiddleware } from "./middleware/security";
import { sendSuccess } from "./utils/apiResponse";
import { asyncHandler } from "./utils/asyncHandler";
import { getEmailLogoPngBuffer } from "./config/emailLogo";
import { sharePreviewService } from "./services/sharePreview.service";

export const createApp = () => {
  const app = express();

  applySecurityMiddleware(app);

  // Mount Resend webhooks with raw JSON body BEFORE global express.json() so Svix signature verification sees exact bytes.
  app.use(
    `/api/${env.API_VERSION}/webhooks`,
    express.raw({ type: "application/json", limit: "256kb" }),
    webhookRoutes
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/", (_req, res) =>
    sendSuccess(res, {
      service: "upwrite-backend",
      version: env.API_VERSION,
      status: "ok",
      docs: `/api/${env.API_VERSION}`
    })
  );

  app.get("/health", (_req, res) =>
    sendSuccess(res, {
      status: "ok",
      service: "upwrite-backend",
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString()
    })
  );

  const requestOrigin = (req: express.Request) => {
    const forwardedProto = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const proto = forwardedProto || req.protocol;
    const host = req.get("x-forwarded-host")?.split(",")[0]?.trim() || req.get("host");
    return host ? `${proto}://${host}` : env.CLIENT_URL;
  };

  app.get(
    "/articles/:username/:slug",
    asyncHandler(async (req, res, next) => {
      const username = String(req.params.username);
      const slug = String(req.params.slug);
      const clientOrigin = typeof req.query.clientOrigin === "string" ? req.query.clientOrigin : env.CLIENT_URL;
      const meta = await sharePreviewService.article(username, slug, {
        clientOrigin,
        imageBaseOrigin: requestOrigin(req)
      });
      if (!meta) return next();

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
      return res.send(sharePreviewService.renderArticleHtml(meta));
    })
  );

  app.get(
    "/profile/:username",
    asyncHandler(async (req, res, next) => {
      const username = String(req.params.username);
      const clientOrigin = typeof req.query.clientOrigin === "string" ? req.query.clientOrigin : env.CLIENT_URL;
      const meta = await sharePreviewService.profile(username, {
        clientOrigin,
        imageBaseOrigin: requestOrigin(req)
      });
      if (!meta) return next();

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
      return res.send(sharePreviewService.renderProfileHtml(meta));
    })
  );

  app.get("/share/upwrite-og.png", (_req, res) => {
    const png = sharePreviewService.renderBrandPng();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    return res.send(png);
  });

  app.get("/share/upwrite-logo.png", (_req, res) => {
    const png = getEmailLogoPngBuffer();
    if (!png) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
    return res.send(png);
  });

  app.get(
    "/share/articles/:username/:slug/og.png",
    asyncHandler(async (req, res, next) => {
      const username = String(req.params.username);
      const slug = String(req.params.slug);
      const meta = await sharePreviewService.article(username, slug, {
        imageBaseOrigin: requestOrigin(req)
      });
      if (!meta) return next();

      const png = sharePreviewService.renderArticlePng(meta);
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
      return res.send(png);
    })
  );

  app.get(
    "/share/articles/:username/:slug/preview.svg",
    asyncHandler(async (req, res, next) => {
      const username = String(req.params.username);
      const slug = String(req.params.slug);
      const meta = await sharePreviewService.article(username, slug, {
        imageBaseOrigin: requestOrigin(req)
      });
      if (!meta) return next();

      res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
      return res.send(sharePreviewService.renderFallbackImage(meta));
    })
  );

  app.use(`/api/${env.API_VERSION}`, apiRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
