import { Router } from "express";
import { getAIUsage } from "#controller/usage.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

router.use(verifyJWT);

// GET /api/v1/usage/ai
router.route("/ai").get(getAIUsage);

export default router;
