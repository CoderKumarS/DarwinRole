import { Router } from "express";
import {
  createRole,
  getRolesByProject,
  updateRole,
  deleteRole,
  suggestRole,
} from "#controller/role.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";
import { aiGenerateRoles } from "#controller/ai.controller.js";
import { aiRateLimiter } from "#middleware/aiRateLimiter.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

// Role Routes Manager
router.route("/")
  .post(createRole) // Create new role
router.route("/:id")
  .get(getRolesByProject) // Get roles by project
  .patch(updateRole) // Update role
  .delete(deleteRole) // Delete role

router.route("/suggest")
  .post(suggestRole); // Suggest role (Employee)

router.route("/:id/ai-generate")
  .post(aiRateLimiter, aiGenerateRoles); // Generate roles via AI (rate limited)

export default router;
