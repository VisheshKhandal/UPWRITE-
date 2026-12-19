import { Router } from "express";
import { searchController } from "../controllers/search.controller";
import { optionalAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import { searchQuerySchema } from "../validations/search.validation";

const router = Router();

router.get("/", optionalAuth, validateRequest(searchQuerySchema), searchController.search);

export default router;