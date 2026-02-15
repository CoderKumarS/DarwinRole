import { Router } from "express";
import {
    createProject,
    getProjects,
    getProjectById,
    updateProject,
    deleteProject
} from "#controller/project.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

// Project Routes Manager
router.route("/")
    .post(createProject) // Create new project
    .get(getProjects); // Get all projects of logged-in manager

router.route("/:id")
    .get(getProjectById) // Get single project by ID
    .patch(updateProject) // Update project
    .delete(deleteProject); // Delete project

export default router;