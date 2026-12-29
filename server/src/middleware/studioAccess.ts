import { RefreshTokenModel } from "../models/RefreshToken";
import { UserModel, UserRole } from "../models/User";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { requireAuth, requireRole } from "./auth";
import type { RequestHandler } from "express";

export const activeAdministrators = {
  role: UserRole.ADMIN,
  deletedAt: { $exists: false },
  suspendedAt: { $exists: false }
};

const privateResponse: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, private");
  next();
};

const requireCurrentSession = asyncHandler(async (req, _res, next) => {
  const { id, sessionId } = req.user!;
  if (!await UserModel.exists({ _id: id, ...activeAdministrators })) {
    throw new AppError("Administrator access required", 403);
  }
  const session = sessionId && await RefreshTokenModel.exists({
    _id: sessionId,
    user: id,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() }
  });
  if (!session) throw new AppError("Administrator session expired", 401);
  next();
});

export const studioAccess = [privateResponse, requireAuth, requireRole(UserRole.ADMIN), requireCurrentSession];
