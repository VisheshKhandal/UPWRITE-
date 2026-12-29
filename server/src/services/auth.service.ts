import bcrypt from "bcryptjs";
import { RefreshTokenModel } from "../models/RefreshToken";
import { SecurityEventModel, SecurityEventType } from "../models/SecurityEvent";
import { UserModel, UserRole } from "../models/User";
import { AppError } from "../utils/AppError";
import {
  hashToken,
  refreshTokenExpiryDate,
  signAccessToken,
  signEmailLoginChallengeToken,
  signEmailVerificationToken,
  signRefreshToken,
  signTwoFactorChallengeToken,
  verifyEmailLoginChallengeToken,
  verifyRefreshToken,
  verifyTwoFactorChallengeToken
} from "../utils/tokens";
import { verifyTotp } from "../utils/totp";
import {
  accountSecurityEmailService,
  recordSecurityEvent,
  type ClientContext
} from "./accountSecurityEmail.service";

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
  emailVerified: boolean;
}

const asAuthUser = (user: unknown): AuthUser => {
  const item = user as { _id: unknown; role?: UserRole; emailVerified?: boolean };
  return {
    _id: item._id,
    role: item.role ?? UserRole.USER,
    emailVerified: Boolean(item.emailVerified)
  };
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
  const refreshToken = signRefreshToken(payload);
  const tokenHash = hashToken(refreshToken);

  const session = await RefreshTokenModel.create({
    user: user._id,
    tokenHash,
    userAgent: context.userAgent,
    ipAddress: context.ipAddress,
    expiresAt: refreshTokenExpiryDate()
  });

  const accessToken = signAccessToken({
    ...payload,
    ...(user.role === UserRole.ADMIN ? { sessionId: String(session._id) } : {})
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
      emailVerified: false,
      emailVerificationRequired: true,
      introCompleted: false,
      onboarding: { required: false, completed: true, completedAt: new Date() }
    });

    const verification = await accountSecurityEmailService.sendVerificationOtpForUser({
      userId: String(user._id),
      context,
      enforceCooldown: false,
      throwOnEmailError: false
    });

    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();

    return {
      requiresEmailVerification: true as const,
      verificationToken: signEmailVerificationToken(String(user._id)),
      user: publicUser,
      verification
    };
  },

  async verifyEmail(userId: string, code: string, context: ClientContext) {
    const { user, alreadyVerified } = await accountSecurityEmailService.verifyEmailOtpForUser({
      userId,
      code,
      context
    });

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();

    return { user: publicUser, ...tokens, alreadyVerified };
  },

  async resendVerification(userId: string, context: ClientContext) {
    return accountSecurityEmailService.sendVerificationOtpForUser({
      userId,
      context,
      enforceCooldown: true,
      throwOnEmailError: true
    });
  },

  async login(input: { emailOrUsername: string; password: string }, context: ClientContext) {
    const identifier = input.emailOrUsername.toLowerCase();
    const user = await UserModel.findOne({
      $or: [{ email: identifier }, { username: identifier }],
      deletedAt: { $exists: false },
      suspendedAt: { $exists: false }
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
    if (user.emailVerificationRequired && !user.emailVerified) {
      const verification = await accountSecurityEmailService.ensureVerificationOtpOnLogin({
        userId: String(user._id),
        context
      });
      return {
        requiresEmailVerification: true as const,
        verificationToken: signEmailVerificationToken(String(user._id)),
        email: String(user.email),
        verificationEmailSent: verification.sent,
        cooldownSeconds: verification.cooldownSeconds
      };
    }

    if (user.securitySettings?.twoFactorEnabled) {
      return {
        requiresTwoFactor: true as const,
        challengeToken: signTwoFactorChallengeToken(String(user._id))
      };
    }

    const hadPriorLogin = Boolean(user.lastLoginAt);
    const seenDevice = context.userAgent
      ? await RefreshTokenModel.exists({
          user: user._id,
          userAgent: context.userAgent,
          revokedAt: { $exists: false }
        })
      : true;

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);

    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, identifier);

    if (hadPriorLogin && context.userAgent && !seenDevice) {
      const newDeviceEvent = await recordSecurityEvent(SecurityEventType.NEW_DEVICE_LOGIN, context, user._id, identifier);
      await accountSecurityEmailService.sendSecurityAlertSafe({
        userId: String(user._id),
        email: String(user.email),
        name: user.name ? String(user.name) : undefined,
        emailAlertsEnabled:
          typeof user.securitySettings?.emailAlerts === "boolean" ? user.securitySettings.emailAlerts : undefined,
        eventId: String(newDeviceEvent._id),
        type: SecurityEventType.NEW_DEVICE_LOGIN,
        context
      });
    }

    return { user: publicUser, ...tokens };
  },

  async requestEmailLogin(email: string, context: ClientContext) {
    return accountSecurityEmailService.requestEmailLoginOtp(email, context);
  },

  async resendEmailLogin(challengeToken: string, context: ClientContext) {
    let payload: ReturnType<typeof verifyEmailLoginChallengeToken>;
    try {
      payload = verifyEmailLoginChallengeToken(challengeToken);
    } catch {
      throw new AppError("Your sign-in session expired. Enter your email again.", 401);
    }
    const result = await accountSecurityEmailService.requestEmailLoginOtp(payload.email, context);
    return {
      ...result,
      challengeToken: signEmailLoginChallengeToken(payload.email)
    };
  },

  async verifyEmailLogin(input: { challengeToken: string; code: string }, context: ClientContext) {
    const { user } = await accountSecurityEmailService.verifyEmailLoginOtp(input, context);

    if (user.securitySettings?.twoFactorEnabled) {
      return {
        requiresTwoFactor: true as const,
        challengeToken: signTwoFactorChallengeToken(String(user._id))
      };
    }

    const email = String(user.email).toLowerCase();
    const hadPriorLogin = Boolean(user.lastLoginAt);
    const seenDevice = context.userAgent
      ? await RefreshTokenModel.exists({
          user: user._id,
          userAgent: context.userAgent,
          revokedAt: { $exists: false }
        })
      : true;

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, email, { method: "email_otp" });

    if (hadPriorLogin && context.userAgent && !seenDevice) {
      const newDeviceEvent = await recordSecurityEvent(SecurityEventType.NEW_DEVICE_LOGIN, context, user._id, email);
      await accountSecurityEmailService.sendSecurityAlertSafe({
        userId: String(user._id),
        email,
        name: user.name ? String(user.name) : undefined,
        emailAlertsEnabled:
          typeof user.securitySettings?.emailAlerts === "boolean" ? user.securitySettings.emailAlerts : undefined,
        eventId: String(newDeviceEvent._id),
        type: SecurityEventType.NEW_DEVICE_LOGIN,
        context
      });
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

    const user = await UserModel.findOne({
      _id: payload.sub,
      deletedAt: { $exists: false },
      suspendedAt: { $exists: false }
    }).select("+securitySettings.twoFactorSecret +securitySettings.backupCodes");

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

    if (user.emailVerificationRequired && !user.emailVerified) {
      const verification = await accountSecurityEmailService.ensureVerificationOtpOnLogin({
        userId: String(user._id),
        context
      });
      return {
        requiresEmailVerification: true as const,
        verificationToken: signEmailVerificationToken(String(user._id)),
        email: String(user.email),
        verificationEmailSent: verification.sent,
        cooldownSeconds: verification.cooldownSeconds
      };
    }

    const hadPriorLogin = Boolean(user.lastLoginAt);
    const seenDevice = context.userAgent
      ? await RefreshTokenModel.exists({
          user: user._id,
          userAgent: context.userAgent,
          revokedAt: { $exists: false }
        })
      : true;

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(asAuthUser(user), context);
    const publicUser = await UserModel.findById(user._id).select(publicUserFields).lean();
    await recordSecurityEvent(SecurityEventType.LOGIN_SUCCESS, context, user._id, email, { method: "2fa" });

    if (hadPriorLogin && context.userAgent && !seenDevice && email) {
      const newDeviceEvent = await recordSecurityEvent(SecurityEventType.NEW_DEVICE_LOGIN, context, user._id, email);
      await accountSecurityEmailService.sendSecurityAlertSafe({
        userId: String(user._id),
        email,
        name: user.name ? String(user.name) : undefined,
        emailAlertsEnabled:
          typeof user.securitySettings?.emailAlerts === "boolean" ? user.securitySettings.emailAlerts : undefined,
        eventId: String(newDeviceEvent._id),
        type: SecurityEventType.NEW_DEVICE_LOGIN,
        context
      });
    }

    return { user: publicUser, ...tokens };
  },

  async loginWithOAuth(identity: OAuthIdentity, context: ClientContext) {
    if (!identity.emailVerified) {
      throw new AppError("OAuth provider did not verify this email address", 400);
    }

    const email = identity.email.toLowerCase();
    let user = await UserModel.findOne({
      $or: [{ provider: identity.provider, providerId: identity.providerId }, { email }],
      deletedAt: { $exists: false }
    });

    if (user?.suspendedAt) {
      throw new AppError("This account is currently suspended", 403);
    }

    const isNewlyVerifiedActivation = !user || !user.emailVerified;

    if (!user) {
      user = await UserModel.create({
        name: identity.name,
        username: await makeUniqueUsername(identity.name, email),
        email,
        provider: identity.provider,
        providerId: identity.providerId,
        emailVerified: true,
        emailVerificationRequired: false,
        emailVerifiedAt: new Date(),
        introCompleted: false,
        onboarding: { required: false, completed: true, completedAt: new Date() }
      });
    } else {
      const wasUnverified = !user.emailVerified;
      if (wasUnverified) {
        // Prevent pre-hijacking: an unverified local password must not survive once an OAuth provider verifies ownership.
        user.passwordHash = undefined;
        await RefreshTokenModel.updateMany(
          { user: user._id, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } }
        );
      }
      user.provider = identity.provider;
      user.providerId = identity.providerId;
      user.emailVerified = true;
      user.emailVerificationRequired = false;
      if (wasUnverified || !user.emailVerifiedAt) {
        user.emailVerifiedAt = new Date();
      }
    }

    user.lastLoginAt = new Date();
    await user.save();

    if (isNewlyVerifiedActivation) {
      await accountSecurityEmailService.sendWelcomeEmailIfEligible(String(user._id));
    }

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
    if (!user || user.deletedAt || user.suspendedAt) {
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

  async forgotPassword(email: string, context: ClientContext = {}, appUrlOverride?: string) {
    return accountSecurityEmailService.requestPasswordReset(email, context, appUrlOverride);
  },

  async resetPassword(input: { token: string; password: string }, context: ClientContext = {}) {
    return accountSecurityEmailService.resetPasswordWithToken(
      { token: input.token, newPassword: input.password },
      context
    );
  }
};
