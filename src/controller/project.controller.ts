import type { Request, Response } from "express";
import Project from "#model/project.model.js";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import mongoose from "mongoose";
import { validateCreateProject } from "#utils/validate.js";

/**
 * @desc Create new project
 * @route POST /api/projects
 * @access Manager
 */
export const createProject = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            // Validate request body
            const validationResult = validateCreateProject(req.body);
            if (!validationResult.valid) {
                throw new ApiError(validationResult.statusCode, validationResult.message);
            }
            const { name, keywords, description, durationWeeks, budget } = req.body;

            // Get manager from auth middleware
            const managerId = (req as any).user?._id;

            if (!managerId) {
                throw new ApiError(401, "Unauthorized");
            }

            // Create Project
            const project = await Project.create({
                name,
                keywords,
                description,
                durationWeeks,
                budget,
                manager: managerId,
            });

            return res
                .status(201)
                .json(
                    new ApiResponse(201, project, "Project created successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode, error.message);
        }
    }
);

/**
 * @desc Get all projects of logged-in manager
 * @route GET /api/projects
 * @access Manager
 */
export const getProjects = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            const managerId = (req as any).user?._id;

            const projects = await Project.find({ manager: managerId }).sort({
                createdAt: -1,
            });

            return res
                .status(200)
                .json(
                    new ApiResponse(200, projects, "Projects fetched successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode, error.message);
        }
    }
);

/**
 * @desc Get single project by ID
 * @route GET /api/projects/:id
 * @access Manager
 */
export const getProjectById = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            const { id: projectId } = req.params;

            if (!projectId || typeof projectId !== "string" || projectId.trim() === "" || !mongoose.Types.ObjectId.isValid(projectId)) {
                throw new ApiError(400, "Invalid project ID");
            }

            const managerId = (req as any).user?._id;

            const project = await Project.findOne({
                _id: projectId,
                manager: managerId,
            });

            if (!project) {
                throw new ApiError(404, "Project not found");
            }

            return res
                .status(200)
                .json(
                    new ApiResponse(200, project, "Project fetched successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode, error.message);
        }
    }
);

/**
 * @desc Update project
 * @route PATCH /api/projects/:id
 * @access Manager
 */
export const updateProject = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            const { id: projectId } = req.params;

            if (!projectId || typeof projectId !== "string" || projectId.trim() === "" || !mongoose.Types.ObjectId.isValid(projectId)) {
                throw new ApiError(400, "Invalid project ID");
            }

            const managerId = (req as any).user?._id;

            const project = await Project.findOne({
                _id: projectId,
                manager: managerId,
            });

            if (!project) {
                throw new ApiError(404, "Project not found");
            }

            const allowedFields = [
                "name",
                "keywords",
                "description",
                "duration",
                "budget",
            ];

            allowedFields.forEach((field) => {
                if (req.body[field] !== undefined) {
                    (project as any)[field] = req.body[field];
                }
            });

            await project.save();

            return res
                .status(200)
                .json(
                    new ApiResponse(200, project, "Project updated successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode, error.message);
        }
    }
);

/**
 * @desc Delete project
 * @route DELETE /api/projects/:id
 * @access Manager
 */
export const deleteProject = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            const { id: projectId } = req.params;

            if (!projectId || typeof projectId !== "string" || projectId.trim() === "" || !mongoose.Types.ObjectId.isValid(projectId)) {
                throw new ApiError(400, "Invalid project ID");
            }

            const managerId = (req as any).user?._id;

            const project = await Project.findOneAndDelete({
                _id: projectId,
                manager: managerId,
            });

            if (!project) {
                throw new ApiError(404, "Project not found");
            }

            return res
                .status(200)
                .json(
                    new ApiResponse(200, null, "Project deleted successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode, error.message);
        }
    }
);
