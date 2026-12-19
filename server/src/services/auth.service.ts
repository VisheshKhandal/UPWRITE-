import bcrypt from "bcryptjs";
import { RefreshTokenModel } from "../models/RefreshToken";
import { SecurityEventModel, SecurityEventType } from "../models/SecurityEvent";
import { UserModel, UserRole } from "../models/User";
import { AppError } from "../utils/AppError";
import {
  hashToken,
  refreshTokenExpiryDate,
  signAccessToken,
  signRefreshToken,
  signTwoFactorChallengeToken,
  verifyRefreshToken,
  verifyTwoFactorChallengeToken
} from "../utils/tokens";
import { verifyTotp } from "../utils/totp";

interface ClientContext {
  userAgent?: string;
  ipAddress?: string;
}

const publicUserFields =
  "name username email role emailVerified avatar bio skills interests socialLinks stats appearanceSettings privacySettings securitySettings.recoveryEmail securitySettings.recoveryEmailVerified securitySettings.emailAlerts securitySettings.inAppNotifications securitySettings.twoFactorEnabled onboarding introCompleted createdAt";

interface AuthUser {
  _id: unknown;
  role: UserRole;
  emailVerified: boolean;
}

type OAuthProvider = "google" | "github";

interface OAuthIdentity {
  provider: OAuthProvider;
  providerId: string;
  name: string;
  email: string;
}

const asAuthUser = (user: unknown): AuthUser => {
  const item = user as { _id: unknown; role?: UserRole; emailVerified?: boolean };
  return {
    _id: item._id,
    role: item.role ?? UserRole.USER,
    emailVerified: Boolean(item.emailVerified)
  };
};

const parseUserAgent = (userAgent = "Unknown") => {
  const browser =
    userAgent.match(/Edg\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Chrome\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Firefox\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Safari\/[\d.]+/)?.[0].replace("/", " ") ??
    "Unknown browser";
  const os = /Windows/i.test(userAgent)
    ? "Windows"
    : /Mac OS|Macintosh/i.test(userAgent)
      ? "macOS"
      : /Android/i.test(userAgent)
        ? "Android"
        : /iPhone|iPad/i.test(userAgent)
          ? "iOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  const device = /Mobile|Android|iPhone/i.test(userAgent) ? "Mobile device" : "Desktop device";
  return { browser, os, device };
};

const recordSecurityEvent = async (
  type: SecurityEventType,
  context: ClientContext,
  userId?: unknown,
  emailOrUsername?: string,
  metadata: Record<string, unknown> = {}
) => {
  await SecurityEventModel.create({
    user: userId,
    emailOrUsername,
    type,
    ...parseUserAgent(context.userAgent),
    ipAddress: context.ipAddress,
    location: context.ipAddress ? "Location unavailable" : undefined,
    metadata
  });
};

const usernameBaseFromIdentity = (name: string, email: string) => {
  const source = email.split("@")[0] || name;
  return (
    source
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24) || "upwriter"
  );
};

const makeUniqueUsername = async (name: string, email: string) => {
  const base = usernameBaseFromIdentity(name, email);
  let username = base.length >= 3 ? base : `${base}_user`;
  let suffix = 0;

  while (await UserModel.exists({ username })) {
    suffix += 1;
    const ending = `_${suffix}`;
    username = `${base.slice(0, 30 - ending.length)}${ending}`;
  }

  return username;
};

const issueTokenPair = async (user: AuthUser, context: ClientContext) => {
  const payload = {
    sub: String(user._id),
    role: user.role,
    emailVerified: user.emailVerified
  };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  const tokenHash = hashToken(refreshToken);

  await RefreshTokenModel.create({
    user: user._id,
    tokenHash,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
    expiresAt: refreshTokenExpiryDate()
  });

  return { accessToken, refreshToken };
};

export const authService = {
  async register(input: { name: string; username: string; email: string; password: string }, context: ClientContext) {
    const existing = await UserModel.exists({
      $or: [{ email: input.email }, { username: input.username }]
    });

    if (existing) {
      throw new AppError("Email or username is already in use", 409);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await UserModel.create({
      name: input.name,
      username: input.username,
      email: input.email,
      passwordHash,
      introCompleted: false,
      onboarding: { required: false, completed: true, completedAt: new Date() }
    });

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();

    return { user: publicUser, ...tokens };
  },

  async login(input: { emailOrUsername: string; password: string }, context: ClientContext) {
    const identifier = input.emailOrUsername.toLowerCase();
    const user = await UserModel.findOne({
      $or: [{ email: identifier }, { username: identifier }],
      deletedAt: { $exists: false }
    }).select("+passwordHash");

    if (!user) {
      await recordSecurityEvent(SecurityEventType.LOGIN_FAILED, context, undefined, identifier);
      throw new AppError("Invalid credentials", 401);
    }

    if (!user.passwordHash) {
      await recordSecurityEvent(SecurityEventType.LOGIN_FAILED, context, user._id, identifier);
      throw new AppError("Use a social login to continue with this account", 401);
    }

    const valid = await bcrypt.compare(input.password, String(user.passwordHash));
    if (!valid) {
      await recordSecurityEvent(SecurityEventType.LOGIN_FAILED, context, user._id, identifier);
      const failedAttempts = await SecurityEventModel.countDocuments({
        $or: [{ user: user._id }, { emailOrUsername: identifier }],
        type: SecurityEventType.LOGIN_FAILED,
        createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) }
      });
      if (failedAttempts >= 5) {
        await recordSecurityEvent(SecurityEventType.MULTIPLE_FAILED_ATTEMPTS, context, user._id, identifier, { failedAttempts });
      }
      throw new AppError("Invalid credentials", 401);
    }
    if (user.securitySettings?.twoFactorEnabled) {
      return {
        requiresTwoFactor: true as const,
        challengeToken: signTwoFactorChallengeToken(String(user._id))
      };
    }
    const seenDevice = await RefreshTokenModel.exists({
      user: user._id,
      userAgent: context.userAgent,
      revokedAt: { $exists: false }
    });
    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);
    
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, identifier);
    if (!seenDevice) {
      await recordSecurityEvent(SecurityEventType.NEW_DEVICE_LOGIN, context, user._id, identifier);
    }

    return { user: publicUser, ...tokens };
  },

  async verifyTwoFactorLogin(input: { challengeToken: string; code: string }, context: ClientContext) {
    let payload: ReturnType<typeof verifyTwoFactorChallengeToken>;
    try {
      payload = verifyTwoFactorChallengeToken(input.challengeToken);
    } catch {
      throw new AppError("Two-factor verification session expired. Please sign in again.", 401);
    }

    const user = await UserModel.findOne({ _id: payload.sub, deletedAt: { $exists: false } }).select(
      "+securitySettings.twoFactorSecret +securitySettings.backupCodes"
    );

    if (!user || !user.securitySettings?.twoFactorEnabled) {
      throw new AppError("Two-factor verification is not active for this account", 401);
    }

    const secret = user.securitySettings.twoFactorSecret ? String(user.securitySettings.twoFactorSecret) : "";
    const email = user.email ? String(user.email) : undefined;
    let verified = Boolean(secret && verifyTotp(secret, input.code));

    if (!verified && user.securitySettings.backupCodes?.length) {
      const normalizedBackup = input.code.replace(/[\s-]+/g, "").toUpperCase();
      for (const entry of user.securitySettings.backupCodes) {
        if (entry.usedAt) continue;
        if (await bcrypt.compare(normalizedBackup, String(entry.codeHash))) {
          entry.usedAt = new Date();
          verified = true;
          break;
        }
      }
    }

    if (!verified) {
      await recordSecurityEvent(SecurityEventType.LOGIN_FAILED, context, user._id, email, { method: "2fa" });
      throw new AppError("Invalid two-factor authentication code", 401);
    }

    const seenDevice = await RefreshTokenModel.exists({
      user: user._id,
      userAgent: context.userAgent,
      revokedAt: { $exists: false }
    });
    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, email, { method: "2fa" });
    if (!seenDevice) {
      await recordSecurityEvent(SecurityEventType.NEW_DEVICE_LOGIN, context, user._id, email);
    }

    return { user: publicUser, ...tokens };
  },

  async loginWithOAuth(identity: OAuthIdentity, context: ClientContext) {
    const email = identity.email.toLowerCase();
    let user = await UserModel.findOne({
      $or: [{ provider: identity.provider, providerId: identity.providerId }, { email }],
      deletedAt: { $exists: false }
    });


    if (!user) {
      user = await UserModel.create({
        name: identity.name,
        username: await makeUniqueUsername(identity.name, email),
        email,
        provider: identity.provider,
        providerId: identity.providerId,
        emailVerified: true,
        introCompleted: false,
        onboarding: { required: false, completed: true, completedAt: new Date() }
      });
    } else if (!user.providerId || user.provider !== identity.provider) {
      user.provider = identity.provider;
      user.providerId = identity.providerId;
      user.emailVerified = true;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, email, { provider: identity.provider });

    return { user: publicUser, ...tokens };
  },

  async refresh(refreshToken?: string, context?: ClientContext) {
    if (!refreshToken) {
      throw new AppError("Refresh token missing", 401);
    }

    const payload = verifyRefreshToken(refreshToken);
    const oldHash = hashToken(refreshToken);
    const storedToken = await RefreshTokenModel.findOne({
      tokenHash: oldHash,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() }
    });

    if (!storedToken) {
      throw new AppError("Invalid refresh token", 401);
    }

    const user = await UserModel.findById(payload.sub);
    if (!user || user.deletedAt) {
      throw new AppError("User no longer exists", 401);
    }

    const tokens = await issueTokenPair(asAuthUser(user), context ?? {});
    storedToken.revokedAt = new Date();
    storedToken.replacedByTokenHash = hashToken(tokens.refreshToken);
    await storedToken.save();

    return tokens;
  },

  async logout(refreshToken?: string) {
    if (!refreshToken) return;

    await RefreshTokenModel.findOneAndUpdate(
      { tokenHash: hashToken(refreshToken), revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
  },

  async logoutAll(userId: string) {
    await RefreshTokenModel.updateMany(
      { user: userId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
  },

  async me(userId: string) {
    const user = await UserModel.findById(userId).select(publicUserFields).lean();
    if (!user) throw new AppError("User not found", 404);
    return user;
  },

  async forgotPassword(email: string) {
    const user = await UserModel.exists({ email });
    // In production this should enqueue an email job. The neutral response prevents account enumeration.
    return { emailQueued: Boolean(user) };
  },

  async resetPassword() {
    throw new AppError("Password reset email flow is prepared but not wired to an email provider yet", 501);
  }
};
