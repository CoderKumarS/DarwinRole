import type { Request, Response } from "express";
import Project from "#model/project.model.js";
import Team from "#model/team.model.js";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import mongoose from "mongoose";
import { validateCreateProject } from "#utils/validate.js";
import * as projectRepository from "#repository/project.repository.js";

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
            const { name, keywords, description, duration, budget } = req.body;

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
                duration,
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
            const user = (req as any).user;
            const userId = user?._id;
            const userRole = user?.role;

            const query: any = {};
            if (userRole === "Manager") {
                query.manager = userId;
            } else if (userRole === "Employee") {
                // Find teams where user is a member
                const memberTeams = await Team.find({ "members.employee": userId });
                const projectIds = memberTeams.map(t => t.project);
                query._id = { $in: projectIds };
            }

            const projects = await Project.find(query).sort({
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

            const user = (req as any).user;
            const userId = user?._id;
            const userRole = user?.role;

            let project = await Project.findById(projectId);

            if (!project) {
                throw new ApiError(404, "Project not found");
            }

            // Authorization check
            if (userRole === "Manager") {
                if (project.manager.toString() !== userId.toString()) {
                    throw new ApiError(403, "Not authorized to view this project");
                }
            } else if (userRole === "Employee") {
                // Check if employee is part of a team for this project
                const team = await Team.findOne({
                    project: projectId,
                    "members.employee": userId
                });
                if (!team) {
                    throw new ApiError(403, "Not authorized to view this project");
                }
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

/**
 * @desc Update project status
 * @route PATCH /api/projects/:id/status
 * @access Manager
 */
export const updateProjectStatus = asyncHandler(
    async (req: Request, res: Response) => {
        const { id: projectId } = req.params;
        const { status } = req.body;

        if (!projectId || !mongoose.Types.ObjectId.isValid(String(projectId))) {
            throw new ApiError(400, "Invalid project ID");
        }

        const validStatuses = ["DRAFT", "TEAM_FORMING", "ACTIVE", "COMPLETED"];
        if (!status || !validStatuses.includes(status)) {
            throw new ApiError(
                400,
                `Invalid status. Must be one of: ${validStatuses.join(", ")}`
            );
        }

        const managerId = (req as any).user?._id;

        const project = await Project.findOne({ _id: projectId, manager: managerId });
        if (!project) throw new ApiError(404, "Project not found");

        if (project.status === status) {
            throw new ApiError(400, `Project is already in ${status} status`);
        }

        // Guard: completing a project requires its team to be COMPLETED
        if (status === "COMPLETED") {
            const team = await Team.findOne({ project: projectId });
            if (!team) {
                throw new ApiError(
                    400,
                    "No team found for this project. A team must exist and be COMPLETED before completing the project"
                );
            }
            if (team.status !== "COMPLETED") {
                throw new ApiError(
                    400,
                    `Team must be COMPLETED before project can be marked COMPLETED. Current team status: ${team.status}`
                );
            }
        }

        project.status = status;
        await project.save();

        return res
            .status(200)
            .json(new ApiResponse(200, project, "Project status updated successfully"));
    }
);

/**
 * @desc Get project statistics with aggregation
 * @route GET /api/projects/stats
 * @access Manager
 */
export const getProjectStats = asyncHandler(
    async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            const userId = user?._id;
            const userRole = user?.role;

            const stats = await projectRepository.getProjectListWithStats(userId, userRole);

            return res
                .status(200)
                .json(
                    new ApiResponse(200, stats, "Project statistics fetched successfully")
                );
        } catch (error: any) {
            throw new ApiError(error.statusCode || 500, error.message);
        }
    }
);
