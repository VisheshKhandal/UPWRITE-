import type { Request, Response } from "express";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { UserModel } from "../models/User";
import { env } from "../config/env";
import { authService } from "../services/auth.service";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { signEmailLoginChallengeToken, verifyEmailLoginChallengeToken } from "../utils/tokens";

const refreshCookieName = "upwrite_refresh";
const googleStateCookieName = "upwrite_google_state";
const githubStateCookieName = "upwrite_github_state";
const googleReturnCookieName = "upwrite_google_return";
const githubReturnCookieName = "upwrite_github_return";
const googleOriginCookieName = "upwrite_google_origin";
const githubOriginCookieName = "upwrite_github_origin";

const cookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: env.isProduction ? ("none" as const) : ("lax" as const),
  domain: env.COOKIE_DOMAIN || undefined,
  maxAge: env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000
};

const oauthStateCookieOptions = {
  ...cookieOptions,
  maxAge: 10 * 60 * 1000
};

const clientContext = (req: Request) => ({
  userAgent: req.headers["user-agent"],
  ipAddress: req.ip
});

const dispatchWithNeutralFloor = async (operation: () => Promise<unknown>, label: string) => {
  const floorMs = env.isTest ? 0 : 280;
  const startedAt = Date.now();
  try {
    await operation();
  } catch (error) {
    console.error(`[auth] ${label} dispatch error`, {
      reason: error instanceof Error ? error.message : "Unknown error"
    });
  }
  const elapsed = Date.now() - startedAt;
  if (floorMs > elapsed) {
    await new Promise((resolve) => setTimeout(resolve, floorMs - elapsed));
  }
};

const setRefreshCookie = (res: Response, refreshToken: string) => {
  res.cookie(refreshCookieName, refreshToken, cookieOptions);
};

const clearRefreshCookie = (res: Response) => {
  res.clearCookie(refreshCookieName, cookieOptions);
};

const googleClient = () => {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CALLBACK_URL) {
    throw new AppError("Google authentication is not configured", 503);
  }

  return new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL);
};

const githubConfig = () => {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.GITHUB_CALLBACK_URL) {
    throw new AppError("GitHub authentication is not configured", 503);
  }

  return {
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    callbackUrl: env.GITHUB_CALLBACK_URL
  };
};

const localOriginRegex = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:(\d+))?$/;
const trustedClientOrigins = new Set(env.CLIENT_ORIGINS);

const sanitizeTrustedOrigin = (candidate: unknown): string | undefined => {
  if (typeof candidate !== "string") return undefined;
  try {
    const origin = new URL(candidate.trim()).origin;
    if (trustedClientOrigins.has(origin) || (env.isDevelopment && localOriginRegex.test(origin))) {
      return origin;
    }
  } catch {
    // Ignore invalid URL candidates.
  }
  return undefined;
};

const resolveRequestClientOrigin = (req: Request): string | undefined => {
  const originHeader = sanitizeTrustedOrigin(req.get("origin"));
  if (originHeader) return originHeader;
  return sanitizeTrustedOrigin(req.get("referer"));
};

const redirectToClient = (res: Response, path = "/", originOverride?: unknown) => {
  const baseOrigin = sanitizeTrustedOrigin(originOverride) || env.CLIENT_URL || env.CLIENT_ORIGIN;
  const target = new URL(path, baseOrigin);
  return res.redirect(target.toString());
};

const safeReturnPath = (value: unknown) => {
  if (typeof value !== "string") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || value.length > 500) return "/";
  return value;
};

const githubRequest = async <T>(url: string, init: RequestInit) => {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "Upwrite OAuth",
      "X-GitHub-Api-Version": "2022-11-28",
      ...init.headers
    }
  });

  if (!response.ok) {
    throw new AppError("GitHub authentication failed", 401);
  }

  return (await response.json()) as T;
};

export const authController = {
  register: asyncHandler(async (req, res) => {
    const result = await authService.register(req.body, clientContext(req));
    return sendSuccess(
      res,
      {
        requiresEmailVerification: true,
        verificationToken: result.verificationToken,
        user: result.user,
        verification: result.verification
      },
      "Account created. Please verify your email address.",
      201
    );
  }),

  verifyEmail: asyncHandler(async (req, res) => {
    const result = await authService.verifyEmail(req.user!.id, req.body.code, clientContext(req));
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(
      res,
      { user: result.user, accessToken: result.accessToken, alreadyVerified: result.alreadyVerified },
      result.alreadyVerified ? "Email already verified" : "Email verified"
    );
  }),

  resendVerification: asyncHandler(async (req, res) => {
    const result = await authService.resendVerification(req.user!.id, clientContext(req));
    return sendSuccess(res, result, "Verification code sent");
  }),

  login: asyncHandler(async (req, res) => {
    const result = await authService.login(req.body, clientContext(req));
    if ("requiresEmailVerification" in result) {
      return sendSuccess(
        res,
        {
          requiresEmailVerification: true,
          verificationToken: result.verificationToken,
          email: result.email,
          verificationEmailSent: result.verificationEmailSent,
          cooldownSeconds: result.cooldownSeconds
        },
        "Email verification required"
      );
    }
    if ("requiresTwoFactor" in result) {
      return sendSuccess(
        res,
        { requiresTwoFactor: true, challengeToken: result.challengeToken },
        "Two-factor verification required"
      );
    }
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, { user: result.user, accessToken: result.accessToken }, "Logged in");
  }),

  verifyTwoFactorLogin: asyncHandler(async (req, res) => {
    const result = await authService.verifyTwoFactorLogin(req.body, clientContext(req));
    if ("requiresEmailVerification" in result) {
      return sendSuccess(
        res,
        {
          requiresEmailVerification: true,
          verificationToken: result.verificationToken,
          email: result.email,
          verificationEmailSent: result.verificationEmailSent,
          cooldownSeconds: result.cooldownSeconds
        },
        "Email verification required"
      );
    }
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, { user: result.user, accessToken: result.accessToken }, "Logged in");
  }),

  requestEmailLogin: asyncHandler(async (req, res) => {
    const context = clientContext(req);
    const email = String(req.body.email).trim().toLowerCase();
    const challengeToken = signEmailLoginChallengeToken(email);

    await dispatchWithNeutralFloor(
      () => authService.requestEmailLogin(email, context),
      "Passwordless login"
    );

    return sendSuccess(
      res,
      {
        accepted: true,
        challengeToken,
        cooldownSeconds: 60,
        expiresMinutes: 10
      },
      "If an eligible account exists for that email, a 6-digit sign-in code has been sent."
    );
  }),

  resendEmailLogin: asyncHandler(async (req, res) => {
    const context = clientContext(req);
    let email: string;
    try {
      email = verifyEmailLoginChallengeToken(req.body.challengeToken).email;
    } catch {
      throw new AppError("Your sign-in session expired. Enter your email again.", 401);
    }

    const refreshedChallengeToken = signEmailLoginChallengeToken(email);
    await dispatchWithNeutralFloor(
      () => authService.requestEmailLogin(email, context),
      "Passwordless resend"
    );

    return sendSuccess(
      res,
      {
        accepted: true,
        challengeToken: refreshedChallengeToken,
        cooldownSeconds: 60,
        expiresMinutes: 10
      },
      "If an eligible account exists for that email, a new sign-in code has been sent."
    );
  }),

  verifyEmailLogin: asyncHandler(async (req, res) => {
    const result = await authService.verifyEmailLogin(req.body, clientContext(req));
    if ("requiresTwoFactor" in result) {
      return sendSuccess(
        res,
        { requiresTwoFactor: true, challengeToken: result.challengeToken },
        "Two-factor verification required"
      );
    }
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, { user: result.user, accessToken: result.accessToken }, "Logged in");
  }),

  googleStart: asyncHandler(async (req, res) => {
    const state = crypto.randomBytes(32).toString("hex");
    const authorizationUrl = googleClient().generateAuthUrl({
      access_type: "offline",
      prompt: "select_account",
      scope: ["openid", "email", "profile"],
      state
    });

    res.cookie(googleStateCookieName, state, oauthStateCookieOptions);
    res.cookie(googleReturnCookieName, safeReturnPath(req.query.returnTo), oauthStateCookieOptions);
    const requestedOrigin = sanitizeTrustedOrigin(req.query.origin) ?? resolveRequestClientOrigin(req);
    if (requestedOrigin) {
      res.cookie(googleOriginCookieName, requestedOrigin, oauthStateCookieOptions);
    } else {
      res.clearCookie(googleOriginCookieName, oauthStateCookieOptions);
    }
    return res.redirect(authorizationUrl);
  }),

  googleCallback: asyncHandler(async (req, res) => {
    const { code, error, state } = req.query;
    const storedState = req.cookies?.[googleStateCookieName];
    const returnTo = safeReturnPath(req.cookies?.[googleReturnCookieName]);
    const returnOrigin = req.cookies?.[googleOriginCookieName];
    res.clearCookie(googleStateCookieName, oauthStateCookieOptions);
    res.clearCookie(googleReturnCookieName, oauthStateCookieOptions);
    res.clearCookie(googleOriginCookieName, oauthStateCookieOptions);

    if (error) {
      console.warn("Google OAuth was cancelled or failed", { error });
      return redirectToClient(res, "/login?oauth=cancelled", returnOrigin);
    }

    if (!code || typeof code !== "string" || !state || typeof state !== "string" || !storedState || state !== storedState) {
      throw new AppError("Invalid Google authentication request", 400);
    }

    try {
      const client = googleClient();
      const { tokens } = await client.getToken(code);
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token ?? "",
        audience: env.GOOGLE_CLIENT_ID
      });
      const payload = ticket.getPayload();

      if (!payload?.sub || !payload.email || payload.email_verified !== true) {
        throw new AppError("Google account did not provide a verified email", 400);
      }

      const result = await authService.loginWithOAuth(
        {
          provider: "google",
          providerId: payload.sub,
          name: payload.name || payload.email.split("@")[0],
          email: payload.email,
          emailVerified: true
        },
        clientContext(req)
      );

      setRefreshCookie(res, result.refreshToken);
      return redirectToClient(res, returnTo, returnOrigin);
    } catch (error) {
      console.error("Google OAuth callback failed", error);
      throw new AppError("Google authentication failed", 401);
    }
  }),

  githubStart: asyncHandler(async (req, res) => {
    const state = crypto.randomBytes(32).toString("hex");
    const config = githubConfig();
    const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
    authorizationUrl.searchParams.set("client_id", config.clientId);
    authorizationUrl.searchParams.set("redirect_uri", config.callbackUrl);
    authorizationUrl.searchParams.set("scope", "read:user user:email");
    authorizationUrl.searchParams.set("state", state);
    authorizationUrl.searchParams.set("allow_signup", "true");

    res.cookie(githubStateCookieName, state, oauthStateCookieOptions);
    res.cookie(githubReturnCookieName, safeReturnPath(req.query.returnTo), oauthStateCookieOptions);
    const requestedOrigin = sanitizeTrustedOrigin(req.query.origin) ?? resolveRequestClientOrigin(req);
    if (requestedOrigin) {
      res.cookie(githubOriginCookieName, requestedOrigin, oauthStateCookieOptions);
    } else {
      res.clearCookie(githubOriginCookieName, oauthStateCookieOptions);
    }
    return res.redirect(authorizationUrl.toString());
  }),

  githubCallback: asyncHandler(async (req, res) => {
    const { code, error, state } = req.query;
    const storedState = req.cookies?.[githubStateCookieName];
    const returnTo = safeReturnPath(req.cookies?.[githubReturnCookieName]);
    const returnOrigin = req.cookies?.[githubOriginCookieName];
    res.clearCookie(githubStateCookieName, oauthStateCookieOptions);
    res.clearCookie(githubReturnCookieName, oauthStateCookieOptions);
    res.clearCookie(githubOriginCookieName, oauthStateCookieOptions);

    if (error) {
      console.warn("GitHub OAuth was cancelled or failed", { error });
      return redirectToClient(res, "/login?oauth=cancelled", returnOrigin);
    }

    if (!code || typeof code !== "string" || !state || typeof state !== "string" || !storedState || state !== storedState) {
      throw new AppError("Invalid GitHub authentication request", 400);
    }

    try {
      const config = githubConfig();
      const token = await githubRequest<{ access_token?: string }>("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.callbackUrl
        })
      });

      if (!token.access_token) {
        throw new AppError("GitHub did not return an access token", 401);
      }

      const [profile, emails] = await Promise.all([
        githubRequest<{ id?: number; name?: string | null; login?: string }>("https://api.github.com/user", {
          headers: { Authorization: `Bearer ${token.access_token}` }
        }),
        githubRequest<Array<{ email: string; primary: boolean; verified: boolean }>>("https://api.github.com/user/emails", {
          headers: { Authorization: `Bearer ${token.access_token}` }
        })
      ]);
      const verifiedEmails = Array.isArray(emails) ? emails.filter((item) => item?.verified === true && typeof item.email === "string") : [];
      const primaryEmail =
        verifiedEmails.find((item) => item.primary === true)?.email ?? verifiedEmails[0]?.email;

      if (!profile.id || !primaryEmail) {
        throw new AppError("GitHub account did not provide a verified email", 400);
      }

      const result = await authService.loginWithOAuth(
        {
          provider: "github",
          providerId: String(profile.id),
          name: profile.name || profile.login || primaryEmail.split("@")[0],
          email: primaryEmail,
          emailVerified: true
        },
        clientContext(req)
      );

      setRefreshCookie(res, result.refreshToken);
      return redirectToClient(res, returnTo, returnOrigin);
    } catch (error) {
      console.error("GitHub OAuth callback failed", error);
      throw new AppError("GitHub authentication failed", 401);
    }
  }),

  refresh: asyncHandler(async (req, res) => {
    const result = await authService.refresh(req.cookies?.[refreshCookieName], clientContext(req));
    setRefreshCookie(res, result.refreshToken);
    return sendSuccess(res, { accessToken: result.accessToken }, "Token refreshed");
  }),

  logout: asyncHandler(async (req, res) => {
    await authService.logout(req.cookies?.[refreshCookieName]);
    clearRefreshCookie(res);
    return sendSuccess(res, null, "Logged out");
  }),

  logoutAll: asyncHandler(async (req, res) => {
    await authService.logoutAll(req.user!.id);
    clearRefreshCookie(res);
    return sendSuccess(res, null, "Logged out from all devices");
  }),

  me: asyncHandler(async (req, res) => {
    const user = await authService.me(req.user!.id);
    return sendSuccess(res, user, "Current user");
  }),

  completeIntro: asyncHandler(async (req, res) => {
    await UserModel.findByIdAndUpdate(req.user!.id, {
      $set: { introCompleted: true, introCompletedAt: new Date() }
    });
    return sendSuccess(res, { introCompleted: true }, "Introduction completed");
  }),

  forgotPassword: asyncHandler(async (req, res) => {
    const context = clientContext(req);
    const email = req.body.email;
    const clientOrigin = resolveRequestClientOrigin(req);
    await dispatchWithNeutralFloor(
      () => authService.forgotPassword(email, context, clientOrigin),
      "Forgot-password"
    );
    return sendSuccess(
      res,
      null,
      "If an account exists for that email, password reset instructions have been sent"
    );
  }),

  resetPassword: asyncHandler(async (req, res) => {
    await authService.resetPassword(req.body, clientContext(req));
    return sendSuccess(res, null, "Password reset successfully. Please sign in with your new password.");
  })
};
