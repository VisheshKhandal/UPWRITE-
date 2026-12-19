import { Router } from "express";
import { synthesisController } from "../controllers/synthesis.controller";
import { optionalAuth, requireAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import {
  analyzeSynthesisSchema,
  assistSynthesisSchema,
  createSynthesisCollectionSchema,
  createSynthesisSchema,
  generateSynthesisSchema,
  publicSynthesisListQuerySchema,
  publishSynthesisSchema,
  synthesisDashboardQuerySchema,
  synthesisIdParamsSchema,
  synthesisSourcesQuerySchema,
  updateSynthesisCollectionSchema,
  updateSynthesisSchema,
  updateSynthesisSourcesSchema
} from "../validations/synthesis.validation";

const router = Router();

// Public published synthesis endpoints (static prefix before private /:id routes)
router.get("/public", optionalAuth, validateRequest(publicSynthesisListQuerySchema), synthesisController.publicList);
router.get("/public/:id", optionalAuth, validateRequest(synthesisIdParamsSchema), synthesisController.publicById);

// Private workspace & source endpoints
router.get("/", requireAuth, validateRequest(synthesisDashboardQuerySchema), synthesisController.dashboard);
router.get("/sources", requireAuth, validateRequest(synthesisSourcesQuerySchema), synthesisController.sources);

router.get("/collections", requireAuth, synthesisController.listCollections);
router.post("/collections", requireAuth, validateRequest(createSynthesisCollectionSchema), synthesisController.createCollection);
router.get("/collections/:id", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.getCollectionById);
router.patch("/collections/:id", requireAuth, validateRequest(updateSynthesisCollectionSchema), synthesisController.updateCollection);
router.delete("/collections/:id", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.deleteCollection);

router.post("/", requireAuth, validateRequest(createSynthesisSchema), synthesisController.create);
router.get("/:id", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.getById);
router.patch("/:id/sources", requireAuth, validateRequest(updateSynthesisSourcesSchema), synthesisController.updateSources);
router.post("/:id/analyze", requireAuth, validateRequest(analyzeSynthesisSchema), synthesisController.analyze);
router.post("/:id/generate", requireAuth, validateRequest(generateSynthesisSchema), synthesisController.generate);
router.post("/:id/assist", requireAuth, validateRequest(assistSynthesisSchema), synthesisController.assist);
router.patch("/:id", requireAuth, validateRequest(updateSynthesisSchema), synthesisController.update);
router.get("/:id/preview", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.preview);
router.post("/:id/publish", requireAuth, validateRequest(publishSynthesisSchema), synthesisController.publish);
router.post("/:id/unpublish", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.unpublish);
router.post("/:id/archive", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.archive);
router.post("/:id/restore", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.restore);
router.delete("/:id", requireAuth, validateRequest(synthesisIdParamsSchema), synthesisController.remove);

export default router;
