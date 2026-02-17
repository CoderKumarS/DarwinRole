import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import Team from "#model/team.model.js";
import Project from "#model/project.model.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";
import Role from "#model/role.model.js";
import matchEmployeesToRole from "#utils/matchingEngine.js";
import { Types } from "mongoose";
import { validateStatusTransition } from "#service/teams/teamLifecycle.service.js";
import { validateTeamBeforeFinalize } from "#service/teams/teamValidation.service.js";
import { aiService } from "#service/ai/ai.service.js";
import Employee from "#model/employee.model.js";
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
 * @route GET /api/v1/teams
 * @access Private
 */
const getDraftTeams = asyncHandler(async (req: Request, res: Response) => {
    try {
        const managerId = (req as any).user?._id;
        const { status } = req.query;

        const query: any = { manager: managerId };

        if (status) {
            const statusList = (status as string).split(",");
            query.status = { $in: statusList };
        }
        const teams = await Team.find(query);

        return res.status(200).json(
            new ApiResponse(200, teams, "Teams fetched successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode || 500, error.message);
    }
});

/**
 * @description Update draft team
 * @route PUT /api/v1/teams/:id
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
 * @route DELETE /api/v1/teams/:id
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

/**
 * @description Generate role suggestions for draft team
 * @route POST /api/v1/teams/:id/suggest
 * @access Private
 */
const generateRoleSuggestions = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { id: teamId } = req.params;
        const managerId = (req as any).user?._id;

        const team = await Team.findById(teamId);
        if (!team) {
            throw new ApiError(404, "Team not found");
        }

        if (team.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "Not authorized");
        }

        if (team.status !== "DRAFT") {
            throw new ApiError(400, "Suggestions can only be generated for DRAFT teams");
        }

        const roles = await Role.find({ project: team.project });

        if (!roles.length) {
            throw new ApiError(400, "No roles defined for this project");
        }

        const project = await Project.findById(team.project);
        if (!project) {
            throw new ApiError(404, "Project not found");
        }

        const storedSuggestions = [];

        for (const role of roles) {
            // 1. Deterministic Scoring
            const matches = await matchEmployeesToRole(
                role._id.toString(),
                role.numberOfPositions * 3 // Top 3 candidates per position
            );

            const roleCandidates = [];

            for (const match of matches) {
                const employee = await Employee.findById(match.employeeId);
                if (!employee) continue;

                // 2. AI Analysis
                const aiAnalysis = await aiService.analyzeCandidate({
                    projectName: project.name,
                    roleName: role.roleName,
                    requiredSkills: role.requiredSkills,
                    skills: employee.skills,
                    currentWorkloadPercentage: employee.currentWorkloadPercentage,
                    performanceRating: employee.performanceRating,
                    pastSuccessRating: 0 // TODO: Add past success rating to employee model or calculate it
                });

                // 3. Hybrid Scoring
                // Normalize deterministic score (assuming it's roughly 0-100 or higher, but let's cap/scale it if needed)
                // The matchEmployeesToRole returns a score. Let's assume it's around 0-100 based on the weights.
                const deterministicScore = Math.min(Math.max(match.score, 0), 100);
                const aiScore = aiAnalysis.confidenceScore;

                const finalScore = (deterministicScore * 0.7) + (aiScore * 0.3);

                roleCandidates.push({
                    employee: employee._id,
                    score: Math.round(finalScore * 100) / 100, // Round to 2 decimals
                    aiConfidence: aiScore,
                    reasoning: aiAnalysis.reasoning,
                    selected: false
                });
            }

            storedSuggestions.push({
                role: role._id,
                candidates: roleCandidates
            });
        }

        team.suggestions = storedSuggestions;
        await team.save();

        return res.status(200).json(
            new ApiResponse(
                200,
                team,
                "Role suggestions generated successfully"
            )
        );
    } catch (error: any) {
        console.error("Generate Suggestions Error:", error);
        throw new ApiError(error.statusCode || 500, error.message);
    }
});

/**
 * @description Select members for draft team
 * @route POST /api/v1/teams/:id/select-members
 * @access Private
 */
const selectCandidate = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;

    const { roleId, employeeId, allocationPercentage } = req.body;

    if (!roleId || !employeeId) {
        throw new ApiError(400, "roleId and employeeId are required");
    }

    const team = await Team.findById(teamId);

    if (!team) {
        throw new ApiError(404, "Team not found");
    }

    // Authorization
    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to modify this team");
    }

    // Status validation
    if (team.status !== "DRAFT") {
        throw new ApiError(400, "Cannot modify team after invitations sent");
    }

    // Prevent duplicate employee selection
    const alreadyAdded = team.members.some(
        (m) => m.employee.toString() === employeeId
    );

    if (alreadyAdded) {
        throw new ApiError(400, "Employee already selected");
    }

    // Validate role exists
    const role = await Role.findById(roleId);

    if (!role) {
        throw new ApiError(404, "Role not found");
    }

    // Check role capacity
    const alreadyFilled = team.members.filter(
        (m) => m.role.toString() === roleId
    ).length;

    if (alreadyFilled >= role.numberOfPositions) {
        throw new ApiError(400, "All positions for this role are already filled");
    }

    // Find suggestion entry
    const roleSuggestion = team.suggestions.find(
        (r) => r.role.toString() === roleId
    );

    if (!roleSuggestion) {
        throw new ApiError(404, "Role suggestion not found");
    }

    const candidate = roleSuggestion.candidates.find(
        (c) => c.employee.toString() === employeeId
    );

    if (!candidate) {
        throw new ApiError(404, "Employee not found in suggestions");
    }

    if (candidate.selected) {
        throw new ApiError(400, "Candidate already selected");
    }

    // Allocation validation
    const allocation = allocationPercentage || 100;

    if (allocation < 0 || allocation > 100) {
        throw new ApiError(400, "Allocation must be between 0 and 100");
    }

    // Add to team members
    team.members.push({
        employee: new Types.ObjectId(employeeId),
        role: new Types.ObjectId(roleId),
        allocationPercentage: allocation,
    });

    // Mark suggestion as selected
    candidate.selected = true;

    await team.save();

    return res.status(200).json(
        new ApiResponse(200, team, "Candidate selected successfully")
    );
});

/**
 * @description Update team status
 * @route PATCH /api/v1/teams/:id/status
 * @access Private
 */
const updateTeamStatus = asyncHandler(async (req: Request, res: Response) => {

    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;

    if (!managerId) {
        throw new ApiError(401, "Unauthorized");
    }

    const team = await Team.findById(teamId);
    if (!team) {
        throw new ApiError(404, "Team not found");
    }

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    const { status } = req.body;

    if (!status) {
        throw new ApiError(400, "Status is required");
    }

    if (!["DRAFT", "FINALIZED", "ACTIVE", "COMPLETED"].includes(status)) {
        throw new ApiError(400, "Invalid status");
    }

    if (team.status === status) {
        throw new ApiError(400, "Team is already in this status");
    }

    validateStatusTransition(team.status, status);
    await validateTeamBeforeFinalize(team, status);

    team.status = status;
    await team.save();

    return res.status(200).json(
        new ApiResponse(200, team, "Team status updated successfully")
    );
});

/**
 * @description Analyze team risk using AI
 * @route GET /api/v1/teams/:id/ai-risk-analysis
 * @access Private
 */
const analyzeTeamRisk = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { id: teamId } = req.params;
        const managerId = (req as any).user?._id;

        const team = await Team.findById(teamId).populate("members.employee");

        if (!team) {
            throw new ApiError(404, "Team not found");
        }

        if (team.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "Not authorized");
        }

        if (team.members.length === 0) {
            throw new ApiError(400, "Cannot analyze an empty team. Please select members first.");
        }

        const project = await Project.findById(team.project);
        if (!project) {
            throw new ApiError(404, "Project not found");
        }

        // Prepare data for AI
        const analysisData = {
            projectName: project.name,
            duration: project.duration,
            budget: project.budget,
            members: team.members.map((m: any) => ({
                name: m.employee.name,
                role: m.role.toString(), // Ideally fetch role name but ID is fine for unique distinction
                skills: m.employee.skills,
                workload: m.employee.currentWorkloadPercentage,
                experience: m.employee.totalExperienceYears,
                performance: m.employee.performanceRating
            }))
        };

        const aiResult = await aiService.analyzeTeamRisk(analysisData);

        // Save analysis to team document
        team.aiAnalysis = {
            ...aiResult,
            lastAnalyzedAt: new Date()
        };
        await team.save();

        return res.status(200).json(
            new ApiResponse(200, team.aiAnalysis, "Team risk analysis completed successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode || 500, error.message);
    }
});


export { createDraftTeam, getDraftTeams, updateDraftTeam, deleteDraftTeam, generateRoleSuggestions, selectCandidate, updateTeamStatus, analyzeTeamRisk };