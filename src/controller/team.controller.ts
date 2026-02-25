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
import { aiUsageService } from "#service/ai/usage.service.js";
import * as teamRepository from "#repository/team.repository.js";
import { syncProjectStatus } from "#service/lifecycle.service.js";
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
        const { name, projectId, teamType, matchingSettings } = req.body;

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

        // Check if a team already exists for this project
        const existingTeam = await Team.findOne({ project: projectId });
        if (existingTeam) {
            throw new ApiError(409, `A team already exists for this project: "${existingTeam.name}". Delete or edit the existing team instead.`);
        }

        // Role suggestions will be handled by the generateSuggestions endpoint

        const team = await Team.create({
            name,
            project: projectId,
            manager: managerId,
            status: "DRAFT",
            teamType: teamType || "TECHNICAL",
            matchingSettings: matchingSettings || {
                skillWeight: 50,
                experienceWeight: 10,
                performanceWeight: 10,
                workloadWeight: 20,
                availabilityWeight: 10
            },
            members: [],
        });

        // Update project status (e.g. DRAFT -> TEAM_FORMING)
        await syncProjectStatus(projectId);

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
        const user = (req as any).user;
        const userId = user?._id;
        const userRole = user?.role;
        const { status, projectId } = req.query;

        const query: any = {};
        if (userRole === "Manager") {
            query.manager = userId;
        } else if (userRole === "Employee") {
            query["members.employee"] = userId;
        }

        if (status) {
            const statusList = (status as string).split(",");
            query.status = { $in: statusList };
        }

        if (projectId) {
            query.project = projectId;
        }
        const teams = await Team.find(query)
            .populate('openRoles.role')
            .populate('members.employee')
            .populate('members.role');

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
        if (name) team.name = name;
        if (projectId) team.project = projectId;

        // Also allow updating status if provided
        if (req.body.status) team.status = req.body.status;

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

        // Update project status (if it was the last team, or status needs re-calc)
        await syncProjectStatus(String(team.project));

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
        const { roleId } = req.body; // optional — if provided, only generate for this role

        const team = await Team.findById(teamId);
        if (!team) {
            throw new ApiError(404, "Team not found");
        }

        if (team.manager.toString() !== managerId.toString()) {
            throw new ApiError(403, "Not authorized");
        }

        // Only allow suggestions for teams still in formation stages
        if (!["DRAFT", "INVITATIONS_SENT", "WAITING"].includes(team.status)) {
            throw new ApiError(400, `Cannot refresh suggestions for a ${team.status} team. Allowed stages: DRAFT, INVITATIONS_SENT, WAITING.`);
        }

        const project = await Project.findById(team.project);
        if (!project) {
            throw new ApiError(404, "Project not found");
        }

        // If roleId provided, only process that role; else process all project roles
        let roles;
        if (roleId) {
            const singleRole = await Role.findOne({ _id: roleId, project: team.project });
            if (!singleRole) {
                throw new ApiError(404, "Role not found or does not belong to this project");
            }
            roles = [singleRole];
        } else {
            roles = await Role.find({ project: team.project });
            if (!roles.length) {
                throw new ApiError(400, "No roles defined for this project");
            }
        }

        const newSuggestions = [];

        for (const role of roles) {
            // Check if role is already filled in this team
            const membersInRole = team.members.filter(
                (m) => m.role.toString() === role._id.toString()
            ).length;
            const openRoleEntry = team.openRoles.find(
                (or) => or.role.toString() === role._id.toString()
            );
            const targetCount = openRoleEntry ? openRoleEntry.count : 0;

            // For bulk generation (no specific roleId): skip roles that are already filled/closed
            // For a specific roleId (Refresh button): always generate, regardless of status
            if (!roleId && team.status !== "DRAFT") {
                if (membersInRole >= targetCount && targetCount > 0) {
                    // Role is filled — skip in bulk mode
                    continue;
                }
                if (!openRoleEntry) {
                    // Not an open role — skip in bulk mode
                    continue;
                }
            }

            // 1. Deterministic Scoring with weights
            const matches = await matchEmployeesToRole(
                role._id.toString(),
                role.numberOfPositions * 3, // Top 3 candidates per position
                team.matchingSettings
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
                    pastSuccessRating: 0
                });

                // 3. Hybrid Scoring
                const deterministicScore = Math.min(Math.max(match.score, 0), 100);
                const aiScore = aiAnalysis.confidenceScore;
                const finalScore = (deterministicScore * 0.7) + (aiScore * 0.3);

                roleCandidates.push({
                    employee: employee._id,
                    score: Math.round(finalScore * 100) / 100,
                    aiConfidence: aiScore,
                    reasoning: aiAnalysis.reasoning,
                    selected: false
                });
            }

            newSuggestions.push({
                role: role._id,
                candidates: roleCandidates
            });
        }

        if (roleId) {
            // Merge: replace existing suggestion for this role, keep others intact
            const roleIdStr = String(roleId);
            const filtered = team.suggestions.filter(
                (s) => s.role.toString() !== roleIdStr
            );
            team.suggestions = [...filtered, ...newSuggestions] as typeof team.suggestions;
        } else {
            team.suggestions = newSuggestions as typeof team.suggestions;
        }

        await team.save();

        // Track AI usage for candidate matching (fire-and-forget)
        aiUsageService.trackUsage({
            projectId: String(team.project),
            tenantId: String(managerId),
            serviceProvider: 'gemini',
            feature: 'candidate_matching',
            tokensInput: 0,
            tokensOutput: 0,
            model: 'gemini-flash-latest',
            status: 'success'
        });

        const populated = await Team.findById(team._id)
            .populate('suggestions.role')
            .populate({
                path: 'suggestions.candidates.employee',
                select: 'name skills currentWorkloadPercentage performanceRating totalExperienceYears availabilityStatus'
            });

        return res.status(200).json(
            new ApiResponse(
                200,
                populated,
                roleId
                    ? `Suggestions generated for role ${roleId}`
                    : "Role suggestions generated successfully"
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

    if (!["DRAFT", "INVITATIONS_SENT", "WAITING", "CONFIRMED", "FINALIZED", "FAILED", "ACTIVE", "COMPLETED"].includes(status)) {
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

        // Track AI usage for risk analysis (fire-and-forget)
        aiUsageService.trackUsage({
            projectId: String(team.project),
            tenantId: String(managerId),
            serviceProvider: 'gemini',
            feature: 'risk_analysis',
            tokensInput: 0,
            tokensOutput: 0,
            model: 'gemini-flash-latest',
            status: 'success'
        });

        return res.status(200).json(
            new ApiResponse(200, team.aiAnalysis, "Team risk analysis completed successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode || 500, error.message);
    }
});


/**
 * @description Add a role to team's open positions
 * @route POST /api/v1/teams/:id/open-roles
 * @access Private
 */
const addOpenRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;
    const { roleId, count = 1 } = req.body;

    if (!roleId) {
        throw new ApiError(400, "roleId is required");
    }

    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 20) {
        throw new ApiError(400, "count must be an integer between 1 and 20");
    }

    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, "Team not found");

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    if (!['DRAFT', 'INVITATIONS_SENT'].includes(team.status)) {
        throw new ApiError(400, "Cannot modify open roles after team is ACTIVE or COMPLETED");
    }

    // Verify the role belongs to the same project
    const role = await Role.findById(roleId);
    if (!role) throw new ApiError(404, "Role not found");

    if (role.project.toString() !== team.project.toString()) {
        throw new ApiError(400, "Role does not belong to this team's project");
    }

    // Duplicate check: increment count if already present
    const existing = team.openRoles.find(
        (or) => or.role.toString() === roleId
    );

    if (existing) {
        const newCount = existing.count + parsedCount;
        if (newCount > 20) throw new ApiError(400, "Total count cannot exceed 20 for a single role");
        existing.count = newCount;
    } else {
        team.openRoles.push({
            role: new Types.ObjectId(roleId),
            count: parsedCount,
            addedAt: new Date()
        });
    }

    await team.save();

    const populated = await team.populate('openRoles.role');

    return res.status(200).json(
        new ApiResponse(200, populated, "Role added to open positions successfully")
    );
});

/**
 * @description Remove a role from team's open positions
 * @route DELETE /api/v1/teams/:id/open-roles/:roleId
 * @access Private
 */
const removeOpenRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId, roleId } = req.params;
    const managerId = (req as any).user?._id;

    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, "Team not found");

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    if (!['DRAFT', 'INVITATIONS_SENT'].includes(team.status)) {
        throw new ApiError(400, "Cannot modify open roles after team is ACTIVE or COMPLETED");
    }

    const before = team.openRoles.length;
    team.openRoles = team.openRoles.filter(
        (or) => or.role.toString() !== roleId
    ) as typeof team.openRoles;

    if (team.openRoles.length === before) {
        throw new ApiError(404, "Role not found in open positions");
    }

    await team.save();

    const populated = await team.populate('openRoles.role');

    return res.status(200).json(
        new ApiResponse(200, populated, "Role removed from open positions successfully")
    );
});

/**
 * @description Get team statistics with aggregation
 * @route GET /api/v1/teams/stats
 * @access Private
 */
const getTeamStats = asyncHandler(async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const userId = user?._id;
        const userRole = user?.role;
        const stats = await teamRepository.getTeamListWithStats(userId, userRole);

        return res.status(200).json(
            new ApiResponse(200, stats, "Team statistics fetched successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode || 500, error.message);
    }
});

/**
 * @description Get team by ID with detailed stats
 * @route GET /api/v1/teams/:id
 * @access Private
 */
const getTeamById = asyncHandler(async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        const userId = user?._id;
        const userRole = user?.role;

        const { id } = req.params;
        const teamIdStr = id as string;
        const team = await teamRepository.getTeamDetailedById(teamIdStr);

        if (!team) {
            throw new ApiError(404, "Team not found");
        }

        // Authorization check
        if (userRole === "Manager") {
            if (team.manager._id.toString() !== userId.toString()) {
                throw new ApiError(403, "Not authorized to view this team");
            }
        } else if (userRole === "Employee") {
            const isMember = team.members.some((m: any) => m.employee._id.toString() === userId.toString());
            if (!isMember) {
                throw new ApiError(403, "Not authorized to view this team");
            }
        }

        return res.status(200).json(
            new ApiResponse(200, team, "Team details fetched successfully")
        );
    } catch (error: any) {
        throw new ApiError(error.statusCode || 500, error.message);
    }
});

export {
    createDraftTeam,
    getDraftTeams,
    updateDraftTeam,
    deleteDraftTeam,
    getTeamById,
    generateRoleSuggestions,
    selectCandidate,
    updateTeamStatus,
    analyzeTeamRisk,
    addOpenRole,
    removeOpenRole,
    getTeamStats
};