import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import type { UserRole } from "../models/User";

export interface TokenPayload {
  sub: string;
  role: UserRole;
  emailVerified: boolean;
  sessionId?: string;
}

export const signAccessToken = (payload: TokenPayload) =>
  jwt.sign(payload, env.ACCESS_TOKEN_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN as jwt.SignOptions["expiresIn"]
  });

export const signRefreshToken = (payload: TokenPayload) =>
  jwt.sign(payload, env.REFRESH_TOKEN_SECRET, {
    jwtid: crypto.randomUUID(),
    expiresIn: `${env.REFRESH_TOKEN_EXPIRES_IN_DAYS}d` as jwt.SignOptions["expiresIn"]
  });

export const verifyAccessToken = (token: string) =>
  jwt.verify(token, env.ACCESS_TOKEN_SECRET) as TokenPayload;

export const verifyRefreshToken = (token: string) =>
  jwt.verify(token, env.REFRESH_TOKEN_SECRET) as TokenPayload;

export const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const authSecretDerivationKey = (purpose: string) =>
  crypto.createHmac("sha256", env.ACCESS_TOKEN_SECRET).update(`upwrite:${purpose}`).digest();

export const generateNumericOtp = (digits = 6) => {
  const max = 10 ** digits;
  return crypto.randomInt(0, max).toString().padStart(digits, "0");
};

export const hashEmailOtp = (otp: string, userId: string, email: string) =>
  crypto
    .createHmac("sha256", authSecretDerivationKey("email-otp"))
    .update(`${userId}:${email.toLowerCase()}:${otp}`)
    .digest("hex");

export const hashEmailLoginOtp = (otp: string, userId: string, email: string) =>
  crypto
    .createHmac("sha256", authSecretDerivationKey("email-login-otp"))
    .update(`${userId}:${email.toLowerCase()}:${otp}`)
    .digest("hex");

export const generatePasswordResetToken = () => crypto.randomBytes(32).toString("hex");

export const hashPasswordResetToken = (token: string) =>
  crypto
    .createHmac("sha256", authSecretDerivationKey("password-reset"))
    .update(token)
    .digest("hex");

export const timingSafeHexEqual = (a: string, b: string) => {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const refreshTokenExpiryDate = () => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_EXPIRES_IN_DAYS);
  return expiresAt;
};

const twoFactorChallengeSecret = () =>
  crypto.createHmac("sha256", env.ACCESS_TOKEN_SECRET).update("upwrite:2fa-challenge").digest("hex");

export interface TwoFactorChallengePayload {
  sub: string;
  purpose: "2fa_challenge";
}

export const signTwoFactorChallengeToken = (userId: string) =>
  jwt.sign({ sub: userId, purpose: "2fa_challenge" }, twoFactorChallengeSecret(), {
    expiresIn: "5m"
  });

export const verifyTwoFactorChallengeToken = (token: string): TwoFactorChallengePayload => {
  const decoded = jwt.verify(token, twoFactorChallengeSecret()) as TwoFactorChallengePayload;
  if (decoded?.purpose !== "2fa_challenge" || !decoded.sub) {
    throw new Error("Invalid 2FA challenge token");
  }
  return decoded;
};

const emailVerificationSessionSecret = () =>
  crypto.createHmac("sha256", env.ACCESS_TOKEN_SECRET).update("upwrite:email-verification-session").digest("hex");

export interface EmailVerificationSessionPayload {
  sub: string;
  purpose: "email_verification";
}

export const signEmailVerificationToken = (userId: string) =>
  jwt.sign({ sub: userId, purpose: "email_verification" }, emailVerificationSessionSecret(), {
    expiresIn: "30m"
  });

export const verifyEmailVerificationToken = (token: string): EmailVerificationSessionPayload => {
  const decoded = jwt.verify(token, emailVerificationSessionSecret()) as EmailVerificationSessionPayload;
  if (decoded?.purpose !== "email_verification" || !decoded.sub) {
    throw new Error("Invalid email verification token");
  }
  return decoded;
};

const emailLoginChallengeSecret = () =>
  crypto.createHmac("sha256", env.ACCESS_TOKEN_SECRET).update("upwrite:email-login-challenge").digest("hex");

export interface EmailLoginChallengePayload {
  email: string;
  purpose: "email_login_challenge";
  nonce: string;
}

export const signEmailLoginChallengeToken = (email: string) =>
  jwt.sign(
    { email: email.trim().toLowerCase(), purpose: "email_login_challenge", nonce: crypto.randomUUID() },
    emailLoginChallengeSecret(),
    { expiresIn: "10m" }
  );

export const verifyEmailLoginChallengeToken = (token: string): EmailLoginChallengePayload => {
  const decoded = jwt.verify(token, emailLoginChallengeSecret()) as EmailLoginChallengePayload;
  if (decoded?.purpose !== "email_login_challenge" || !decoded.email) {
    throw new Error("Invalid email login challenge");
  }
  return decoded;
};
