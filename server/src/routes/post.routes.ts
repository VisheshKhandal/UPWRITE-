import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { postController } from "../controllers/post.controller";
import { optionalAuth, requireAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import {
  createPostSchema,
  postIdParamsSchema,
  postListQuerySchema,
  previewSourceSchema,
  resolveArticleSourceSchema,
  updatePostSchema
} from "../validations/post.validation";

const router = Router();

const sourcePreviewLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isDevelopment ? 120 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many link preview requests. Please pause a moment and try again."
  }
});

router.post(
  "/sources/preview",
  optionalAuth,
  sourcePreviewLimiter,
  validateRequest(previewSourceSchema),
  postController.previewSource
);
router.get(
  "/sources/resolve-article",
  optionalAuth,
  validateRequest(resolveArticleSourceSchema),
  postController.resolveArticleSource
);

router.get("/", optionalAuth, validateRequest(postListQuerySchema), postController.list);
router.post("/", requireAuth, validateRequest(createPostSchema), postController.create);
router.get("/:id", optionalAuth, validateRequest(postIdParamsSchema), postController.getById);
router.patch("/:id", requireAuth, validateRequest(updatePostSchema), postController.update);
router.delete("/:id", requireAuth, validateRequest(postIdParamsSchema), postController.remove);

export default router;
