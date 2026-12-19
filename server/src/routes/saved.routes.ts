import { Router } from "express";
import { interactionController } from "../controllers/interaction.controller";
import { requireAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import { bookmarkToggleSchema, savedListQuerySchema } from "../validations/interaction.validation";

const router = Router();

router.get("/", requireAuth, validateRequest(savedListQuerySchema), interactionController.listSaved);
router.post("/", requireAuth, validateRequest(bookmarkToggleSchema), interactionController.save);

export default router;
