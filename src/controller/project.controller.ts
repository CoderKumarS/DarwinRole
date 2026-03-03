import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import mongoose from "mongoose";
import { validateCreateProject } from "#utils/validate.js";
import {
    getProjectListWithStats,
    findProjectById,
    createProject as createProjectInDb,
    findProjectByIdAndManager,
    findAndDeleteProject,
    findProjectsForEmployee,
    findProjectsByManager,
    findTeamForProject,
    findTeamForEmployee
} from "#repository/project.repository.js";


/**
 * @desc Create new project
 * @route POST /api/projects
 * @access Manager
 */
export const createProject = asyncHandler(async (req: Request, res: Response) => {

    const validationResult = validateCreateProject(req.body);
    if (!validationResult.valid) {
        throw new ApiError(validationResult.statusCode, validationResult.message);
    }
    const { name, keywords, description, duration, budget } = req.body;
    const managerId = (req as any).user?._id;
    if (!managerId) throw new ApiError(401, "Unauthorized");

    const project = await createProjectInDb({ name, keywords, description, duration, budget, manager: managerId });

    return res.status(201).json(new ApiResponse(201, project, "Project created successfully"));
});

/**
 * @desc Get all projects of logged-in user
 * @route GET /api/projects
 * @access Manager|Employee
 */
export const getProjects = asyncHandler(async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    let projects;
    if (userRole === "Manager") {
        projects = await findProjectsByManager(String(userId));
    } else {
        projects = await findProjectsForEmployee(String(userId));
    }

    return res.status(200).json(new ApiResponse(200, projects, "Projects fetched successfully"));
});

/**
 * @desc Get single project by ID
 * @route GET /api/projects/:id
 * @access Manager|Employee
 */
export const getProjectById = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    if (!projectId || !mongoose.Types.ObjectId.isValid(String(projectId))) {
        throw new ApiError(400, "Invalid project ID");
    }

    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    const project = await findProjectById(String(projectId));
    if (!project) throw new ApiError(404, "Project not found");

    if (userRole === "Manager") {
        if (project.manager.toString() !== String(userId)) {
            throw new ApiError(403, "Not authorized to view this project");
        }
    } else if (userRole === "Employee") {
        const team = await findTeamForEmployee(String(projectId), String(userId));
        if (!team) throw new ApiError(403, "Not authorized to view this project");
    }

    return res.status(200).json(new ApiResponse(200, project, "Project fetched successfully"));
});

/**
 * @desc Update project
 * @route PATCH /api/projects/:id
 * @access Manager
 */
export const updateProject = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    if (!projectId || !mongoose.Types.ObjectId.isValid(String(projectId))) {
        throw new ApiError(400, "Invalid project ID");
    }

    const managerId = (req as any).user?._id;
    const project = await findProjectByIdAndManager(String(projectId), String(managerId));
    if (!project) throw new ApiError(404, "Project not found");

    const allowedFields = ["name", "keywords", "description", "duration", "budget"];
    allowedFields.forEach((field) => {
        if (req.body[field] !== undefined) {
            (project as any)[field] = req.body[field];
        }
    });
    await project.save();

    return res.status(200).json(new ApiResponse(200, project, "Project updated successfully"));
});

/**
 * @desc Delete project
 * @route DELETE /api/projects/:id
 * @access Manager
 */
export const deleteProject = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    if (!projectId || !mongoose.Types.ObjectId.isValid(String(projectId))) {
        throw new ApiError(400, "Invalid project ID");
    }

    const managerId = (req as any).user?._id;
    const project = await findAndDeleteProject(String(projectId), String(managerId));
    if (!project) throw new ApiError(404, "Project not found");

    return res.status(200).json(new ApiResponse(200, null, "Project deleted successfully"));
});

/**
 * @desc Update project status
 * @route PATCH /api/projects/:id/status
 * @access Manager
 */
export const updateProjectStatus = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    const { status } = req.body;

    if (!projectId || !mongoose.Types.ObjectId.isValid(String(projectId))) {
        throw new ApiError(400, "Invalid project ID");
    }

    const validStatuses = ["DRAFT", "TEAM_FORMING", "ACTIVE", "COMPLETED"];
    if (!status || !validStatuses.includes(status)) {
        throw new ApiError(400, `Invalid status. Must be one of: ${validStatuses.join(", ")}`);
    }

    const managerId = (req as any).user?._id;
    const project = await findProjectByIdAndManager(String(projectId), String(managerId));
    if (!project) throw new ApiError(404, "Project not found");

    if (project.status === status) throw new ApiError(400, `Project is already in ${status} status`);

    if (status === "COMPLETED") {
        const team = await findTeamForProject(String(projectId));
        if (!team) throw new ApiError(400, "No team found for this project. A team must exist and be COMPLETED before completing the project");
        if (team.status !== "COMPLETED") throw new ApiError(400, `Team must be COMPLETED before project can be marked COMPLETED. Current team status: ${team.status}`);
    }

    project.status = status;
    await project.save();

    return res.status(200).json(new ApiResponse(200, project, "Project status updated successfully"));
});

import { QueryParser } from "#utils/queryParser.js";

/**
 * @desc Get project statistics with aggregation
 * @route GET /api/projects/stats
 * @access Manager|Employee
 */
export const getProjectStats = asyncHandler(async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;
    const { q } = req.query;

    let advancedQuery = {};
    if (q) {
        try {
            const parser = new QueryParser(String(q));
            advancedQuery = parser.parse();
        } catch (error: any) {
            throw new ApiError(400, `Invalid search query: ${error.message}`);
        }
    }

    const stats = await getProjectListWithStats(String(userId), userRole, advancedQuery);
    return res.status(200).json(new ApiResponse(200, stats, "Project statistics fetched successfully"));
});
