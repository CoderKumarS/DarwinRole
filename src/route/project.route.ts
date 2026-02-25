import { Router } from "express";
import {
    createProject,
    getProjects,
    getProjectById,
    updateProject,
    deleteProject,
    updateProjectStatus,
    getProjectStats
} from "#controller/project.controller.js";
import { aiGenerateRoles } from "#controller/ai.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

// Project Routes Manager
router.route("/")
    .post(createProject) // Create new project
    .get(getProjects); // Get all projects of logged-in manager

router.route("/stats")
    .get(getProjectStats); // Get project statistics with aggregation

router.route("/:id")
    .get(getProjectById) // Get single project by ID
    .patch(updateProject) // Update project
    .delete(deleteProject); // Delete project

// AI Routes Manager
router.route("/:id/ai-generate-roles")
    .post(aiGenerateRoles);

// Status Route
router.route("/:id/status")
    .patch(updateProjectStatus); // Update project status

export default router;