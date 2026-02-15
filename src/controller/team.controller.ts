import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import Team from "#model/team.model.js";
import Project from "#model/project.model.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";

/**
 * @description Create a draft team
 * @route POST /api/v1/teams/draft
 * @access Private
 */
const createDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    try {

        // Get manager from auth middleware
        const managerId = (req as any).user?._id;
        // Get team name and project id from request body
        const { name, projectId } = req.body;

        // Validate request body
        if (!name || !projectId) {
            throw new ApiError(400, "Team name and projectId are required");
        }

        // Check if project exists
        const project = await Project.findById(projectId);
        if (!project) {
            throw new ApiError(404, "Project not found");
        }

        // Check if user is authorized for this project
        if (project.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "You are not authorized for this project");
        }

        // Check if team already exists for this project
        const existingTeam = await Team.findOne({ project: projectId });
        if (existingTeam) {
            throw new ApiError(400, "Team already exists for this project");
        }

        const team = await Team.create({
            name,
            project: projectId,
            manager: managerId,
            status: "DRAFT",
            members: [],
        });

        // Return response
        return res.status(201).json(
            new ApiResponse(201, team, "Draft team created successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode, error.message);
    }
});

/**
 * @description Get draft teams
 * @route GET /api/v1/teams/draft
 * @access Private
 */
const getDraftTeams = asyncHandler(async (req: Request, res: Response) => {
    try {
        const managerId = (req as any).user?._id;
        const teams = await Team.find({ manager: managerId, status: "DRAFT" });
        return res.status(200).json(
            new ApiResponse(200, teams, "Draft teams fetched successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode, error.message);
    }
});

/**
 * @description Update draft team
 * @route PUT /api/v1/teams/draft/:id
 * @access Private
 */
const updateDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    try {
        const managerId = (req as any).user?._id;
        const { id } = req.params;
        const { name, projectId } = req.body;
        const team = await Team.findById(id);
        if (!team) {
            throw new ApiError(404, "Team not found");
        }
        if (team.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "You are not authorized for this team");
        }
        team.name = name;
        team.project = projectId;
        await team.save();
        return res.status(200).json(
            new ApiResponse(200, team, "Draft team updated successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode, error.message);
    }
});

/**
 * @description Delete draft team
 * @route DELETE /api/v1/teams/draft/:id
 * @access Private
 */
const deleteDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    try {
        const managerId = (req as any).user?._id;
        const { id } = req.params;
        const team = await Team.findById(id);
        if (!team) {
            throw new ApiError(404, "Team not found");
        }
        if (team.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "You are not authorized for this team");
        }
        await team.deleteOne();
        return res.status(200).json(
            new ApiResponse(200, {}, "Draft team deleted successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode, error.message);
    }
});

export { createDraftTeam, getDraftTeams, updateDraftTeam, deleteDraftTeam };