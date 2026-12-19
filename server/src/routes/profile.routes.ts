import { Router } from "express";
import { userController } from "../controllers/user.controller";
import { optionalAuth, requireAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import {
  updatePortfolioSchema,
  updateProfileSchema,
  usernameParamsSchema
} from "../validations/user.validation";

const router = Router();

router.get("/me/portfolio", requireAuth, userController.getMyPortfolio);
router.patch("/me/portfolio", requireAuth, validateRequest(updatePortfolioSchema), userController.updateMyPortfolio);
router.patch("/me", requireAuth, validateRequest(updateProfileSchema), userController.updateProfile);
router.get("/:username/portfolio", optionalAuth, validateRequest(usernameParamsSchema), userController.getPublicPortfolio);
router.get("/:username", optionalAuth, validateRequest(usernameParamsSchema), userController.getProfile);

export default router;
