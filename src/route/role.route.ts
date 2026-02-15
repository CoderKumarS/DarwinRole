import { Router } from "express";
import {
  createRole,
  getRolesByProject,
  updateRole,
  deleteRole,
} from "#controller/role.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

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

export default router;
