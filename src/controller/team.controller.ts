import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";
import matchEmployeesToRole from "#utils/matchingEngine.js";
import { Types } from "mongoose";
import { validateStatusTransition } from "#service/teams/teamLifecycle.service.js";
import { validateTeamBeforeFinalize } from "#service/teams/teamValidation.service.js";
import { aiService } from "#service/ai/ai.service.js";
import { aiUsageService } from "#service/ai/usage.service.js";
import { syncProjectStatus, syncTeamStatus } from "#service/lifecycle.service.js";
import {
    getTeamListWithStats,
    getTeamDetailedById,
    findTeamById,
    findTeamByIdPopulated,
    updateTeamStatus,
    createTeam,
    findTeamByProject,
    findTeamsForEmployee
} from "#repository/team.repository.js";
import { findProjectById } from "#repository/project.repository.js";
import { findRoleById, findRolesByProject, findRoleByIdAndProject } from "#repository/role.repository.js";
import Employee from "#model/employee.model.js";
import { createInvitation, findActiveInvitationForRole } from "#repository/invitation.repository.js";
import { createNotification } from "#repository/notification.repository.js";

import { RecommendationService } from "#service/recommendation.service.js";

/**
 * @description Create a draft team
 * @route POST /api/v1/teams/draft
 * @access Private
 */
const createDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    const managerId = (req as any).user?._id;
    const { name, projectId, teamType, matchingSettings } = req.body;

    if (!name || !projectId) throw new ApiError(400, "Team name and projectId are required");

    const project = await findProjectById(String(projectId));
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== String(managerId)) {
        throw new ApiError(403, "You are not authorized for this project");
    }

    const team = await createTeam({
        name,
        project: projectId,
        manager: managerId,
        status: "DRAFT",
        teamType: teamType || "TECHNICAL",
        matchingSettings: matchingSettings || {
            skillWeight: 50, experienceWeight: 10, performanceWeight: 10,
            workloadWeight: 20, availabilityWeight: 10
        },
        members: [],
    });

    await syncProjectStatus(projectId);

    // Role generation is triggered by the frontend immediately after team creation
    return res.status(201).json(new ApiResponse(201, team, "Draft team created successfully."));
});

/**
 * @description Get teams
 * @route GET /api/v1/teams
 * @access Private
 */
const getDraftTeams = asyncHandler(async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;
    const { status, projectId } = req.query;

    // Build a query and pass to raw model for now (filtering is complex, keep here)
    const { default: Team } = await import("#model/team.model.js");
    const query: any = {};
    if (userRole === "Manager") {
        query.manager = userId;
    } else if (userRole === "Employee") {
        query["members.employee"] = userId;
    }
    if (status) {
        query.status = { $in: (status as string).split(",") };
    }
    if (projectId) {
        query.project = projectId;
    }

    const teams = await Team.find(query)
        .populate('openRoles.role')
        .populate('members.employee')
        .populate('members.role');

    return res.status(200).json(new ApiResponse(200, teams, "Teams fetched successfully"));
});

/**
 * @description Update draft team
 * @route PUT /api/v1/teams/:id
 * @access Private
 */
const updateDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    const managerId = (req as any).user?._id;
    const { id } = req.params;
    const { name, projectId } = req.body;

    const team = await findTeamById(id as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "You are not authorized for this team");

    if (name) team.name = name;
    if (projectId) team.project = projectId;
    if (req.body.status) team.status = req.body.status;

    await team.save();
    return res.status(200).json(new ApiResponse(200, team, "Draft team updated successfully"));
});

/**
 * @description Delete draft team
 * @route DELETE /api/v1/teams/:id
 * @access Private
 */
const deleteDraftTeam = asyncHandler(async (req: Request, res: Response) => {
    const managerId = (req as any).user?._id;
    const { id } = req.params;

    const team = await findTeamById(id as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "You are not authorized for this team");

    await team.deleteOne();
    await syncProjectStatus(String(team.project));

    return res.status(200).json(new ApiResponse(200, {}, "Draft team deleted successfully"));
});

/**
 * @description Generate role suggestions for draft team
 * @route POST /api/v1/teams/:id/suggest
 * @access Private
 */
const generateRoleSuggestions = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;
    const { roleId } = req.body;

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");

    if (!["DRAFT", "INVITATIONS_SENT", "WAITING"].includes(team.status)) {
        throw new ApiError(400, `Cannot refresh suggestions for a ${team.status} team. Allowed stages: DRAFT, INVITATIONS_SENT, WAITING.`);
    }

    const project = await findProjectById(String(team.project));
    if (!project) throw new ApiError(404, "Project not found");

    let roles;
    if (roleId) {
        const singleRole = await findRoleByIdAndProject(roleId as string, String(team.project));
        if (!singleRole) throw new ApiError(404, "Role not found or does not belong to this project");
        roles = [singleRole];
    } else {
        roles = await findRolesByProject(String(team.project));
        if (!roles.length) throw new ApiError(400, "No roles defined for this project");
    }

    const newSuggestions = [];

    for (const role of roles) {
        const membersInRole = team.members.filter(m => m.role.toString() === role._id.toString()).length;
        const openRoleEntry = team.openRoles.find(or => or.role.toString() === role._id.toString());
        const targetCount = openRoleEntry ? openRoleEntry.count : 0;

        if (!roleId && team.status !== "DRAFT") {
            if (membersInRole >= targetCount && targetCount > 0) continue;
            if (!openRoleEntry) continue;
        }

        const matches = await matchEmployeesToRole(role._id.toString(), role.numberOfPositions * 3, team.matchingSettings);
        const roleCandidates = [];

        for (const match of matches) {
            const employee = await Employee.findById(match.employeeId);
            if (!employee) continue;

            const aiAnalysis = await aiService.analyzeCandidate({
                projectName: project.name,
                roleName: role.roleName,
                requiredSkills: role.requiredSkills,
                skills: employee.skills,
                currentWorkloadPercentage: employee.currentWorkloadPercentage,
                performanceRating: employee.performanceRating,
                pastSuccessRating: 0
            });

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

        newSuggestions.push({ role: role._id, candidates: roleCandidates });
    }

    if (roleId) {
        const roleIdStr = String(roleId);
        const filtered = team.suggestions.filter(s => s.role.toString() !== roleIdStr);
        team.suggestions = [...filtered, ...newSuggestions] as typeof team.suggestions;
    } else {
        team.suggestions = newSuggestions as typeof team.suggestions;
    }

    await team.save();

    aiUsageService.trackUsage({
        projectId: String(team.project),
        tenantId: String(managerId),
        serviceProvider: 'gemini',
        feature: 'candidate_matching',
        tokensInput: 0, tokensOutput: 0,
        model: 'gemini-flash-latest',
        status: 'success'
    });

    const { default: Team } = await import("#model/team.model.js");
    const populated = await Team.findById(team._id)
        .populate('suggestions.role')
        .populate({ path: 'suggestions.candidates.employee', select: 'name skills currentWorkloadPercentage performanceRating totalExperienceYears availabilityStatus' });

    return res.status(200).json(new ApiResponse(200, populated, roleId ? `Suggestions generated for role ${roleId}` : "Role suggestions generated successfully"));
});

/**
 * @description Select a candidate as a team member
 * @route POST /api/v1/teams/:id/select-candidate
 * @access Private
 */
const selectCandidate = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;
    const { roleId, employeeId, allocationPercentage } = req.body;

    if (!roleId || !employeeId) throw new ApiError(400, "roleId and employeeId are required");

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized to modify this team");
    if (team.status !== "DRAFT") throw new ApiError(400, "Cannot modify team after invitations sent");

    const alreadyAdded = team.members.some(m => m.employee.toString() === employeeId);
    if (alreadyAdded) throw new ApiError(400, "Employee already selected");

    const role = await findRoleById(roleId as string);
    if (!role) throw new ApiError(404, "Role not found");

    const alreadyFilled = team.members.filter(m => m.role.toString() === roleId).length;
    if (alreadyFilled >= role.numberOfPositions) throw new ApiError(400, "All positions for this role are already filled");

    const roleSuggestion = team.suggestions.find(r => r.role.toString() === roleId);
    if (!roleSuggestion) throw new ApiError(404, "Role suggestion not found");

    const candidate = roleSuggestion.candidates.find(c => c.employee.toString() === employeeId);
    if (!candidate) throw new ApiError(404, "Employee not found in suggestions");
    if (candidate.selected) throw new ApiError(400, "Candidate already selected");

    const allocation = allocationPercentage || 100;
    if (allocation < 0 || allocation > 100) throw new ApiError(400, "Allocation must be between 0 and 100");

    team.members.push({ employee: new Types.ObjectId(employeeId), role: new Types.ObjectId(roleId), allocationPercentage: allocation });
    candidate.selected = true;
    await team.save();

    return res.status(200).json(new ApiResponse(200, team, "Candidate selected successfully"));
});

/**
 * @description Update team status
 * @route PATCH /api/v1/teams/:id/status
 * @access Private
 */
const updateTeamStatusHandler = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;
    if (!managerId) throw new ApiError(401, "Unauthorized");

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");

    const { status } = req.body;
    if (!status) throw new ApiError(400, "Status is required");

    const validStatuses = ["DRAFT", "INVITATIONS_SENT", "WAITING", "CONFIRMED", "FINALIZED", "FAILED", "ACTIVE", "COMPLETED"];
    if (!validStatuses.includes(status)) throw new ApiError(400, "Invalid status");
    if (team.status === status) throw new ApiError(400, "Team is already in this status");

    validateStatusTransition(team.status, status);
    await validateTeamBeforeFinalize(team, status);

    team.status = status;
    await team.save();

    return res.status(200).json(new ApiResponse(200, team, "Team status updated successfully"));
});

/**
 * @description Analyze team risk using AI
 * @route GET /api/v1/teams/:id/ai-risk-analysis
 * @access Private
 */
const analyzeTeamRisk = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;

    const team = await findTeamByIdPopulated(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");
    if (team.members.length === 0) throw new ApiError(400, "Cannot analyze an empty team. Please select members first.");

    const project = await findProjectById(String(team.project));
    if (!project) throw new ApiError(404, "Project not found");

    const analysisData = {
        projectName: project.name,
        duration: project.duration,
        budget: project.budget,
        members: team.members.map((m: any) => ({
            name: m.employee.name,
            role: m.role.toString(),
            skills: m.employee.skills,
            workload: m.employee.currentWorkloadPercentage,
            experience: m.employee.totalExperienceYears,
            performance: m.employee.performanceRating
        }))
    };

    const aiResult = await aiService.analyzeTeamRisk(analysisData);

    team.aiAnalysis = { ...aiResult, lastAnalyzedAt: new Date() };
    await team.save();

    aiUsageService.trackUsage({
        projectId: String(team.project),
        tenantId: String(managerId),
        serviceProvider: 'gemini',
        feature: 'risk_analysis',
        tokensInput: 0, tokensOutput: 0,
        model: 'gemini-flash-latest',
        status: 'success'
    });

    return res.status(200).json(new ApiResponse(200, team.aiAnalysis, "Team risk analysis completed successfully"));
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

    if (!roleId) throw new ApiError(400, "roleId is required");

    const parsedCount = Number(count);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 20) {
        throw new ApiError(400, "count must be an integer between 1 and 20");
    }

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");
    if (!['DRAFT', 'INVITATIONS_SENT', 'WAITING'].includes(team.status)) {
        throw new ApiError(400, "Cannot modify open roles after team is ACTIVE or COMPLETED");
    }

    const role = await findRoleById(roleId as string);
    if (!role) throw new ApiError(404, "Role not found");

    // If the role belongs to a different project, clone it into this team's project
    let effectiveRoleId = String(roleId);
    if (role.project.toString() !== team.project.toString()) {
        const RoleModel = (await import("#model/role.model.js")).default;
        // Check if a role with the same name already exists in this project
        const existingClone = await RoleModel.findOne({
            project: team.project,
            roleName: role.roleName
        });

        if (existingClone) {
            effectiveRoleId = String(existingClone._id);
        } else {
            const cloned = await RoleModel.create({
                project: team.project,
                roleName: role.roleName,
                description: role.description ?? '',
                requiredSkills: role.requiredSkills,
                numberOfPositions: role.numberOfPositions,
                priorityLevel: role.priorityLevel
            });
            effectiveRoleId = String((cloned as any)._id);
        }
    }

    const existing = team.openRoles.find(or => or.role.toString() === effectiveRoleId);
    if (existing) {
        const newCount = existing.count + parsedCount;
        if (newCount > 20) throw new ApiError(400, "Total count cannot exceed 20 for a single role");
        existing.count = newCount;
    } else {
        team.openRoles.push({ role: new Types.ObjectId(effectiveRoleId), count: parsedCount, addedAt: new Date() });
    }

    await team.save();

    // Candidate suggestion is triggered by the frontend immediately after role is added
    const populated = await team.populate(['openRoles.role', 'suggestions.role']);
    return res.status(200).json(new ApiResponse(200, populated, "Role added to open positions successfully."));
});

/**
 * @description Remove a role from team's open positions
 * @route DELETE /api/v1/teams/:id/open-roles/:roleId
 * @access Private
 */
const removeOpenRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId, roleId } = req.params;
    const managerId = (req as any).user?._id;

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");
    if (!['DRAFT', 'INVITATIONS_SENT'].includes(team.status)) {
        throw new ApiError(400, "Cannot modify open roles after team is ACTIVE or COMPLETED");
    }

    const before = team.openRoles.length;
    team.openRoles = team.openRoles.filter(or => or.role.toString() !== (roleId as string)) as typeof team.openRoles;
    if (team.openRoles.length === before) throw new ApiError(404, "Role not found in open positions");

    await team.save();
    const populated = await team.populate('openRoles.role');
    return res.status(200).json(new ApiResponse(200, populated, "Role removed from open positions successfully"));
});

/**
 * @description Get team statistics with aggregation
 * @route GET /api/v1/teams/stats
 * @access Private
 */
const getTeamStats = asyncHandler(async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    const stats = await getTeamListWithStats(String(userId), userRole);
    return res.status(200).json(new ApiResponse(200, stats, "Team statistics fetched successfully"));
});

/**
 * @description Get team by ID with detailed stats
 * @route GET /api/v1/teams/:id
 * @access Private
 */
const getTeamById = asyncHandler(async (req: Request, res: Response) => {
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;
    const { id } = req.params;

    const team = await getTeamDetailedById(id as string);
    if (!team) throw new ApiError(404, "Team not found");

    if (userRole === "Manager") {
        if ((team.manager as any)._id.toString() !== String(userId)) {
            throw new ApiError(403, "Not authorized to view this team");
        }
    } else if (userRole === "Employee") {
        const isMember = team.members.some((m: any) => m.employee._id.toString() === String(userId));
        if (!isMember) throw new ApiError(403, "Not authorized to view this team");
    }

    return res.status(200).json(new ApiResponse(200, team, "Team details fetched successfully"));
});

/**
 * @description Add a candidate manually to a role and send invitation
 * @route POST /api/v1/teams/:id/manual-candidate
 * @access Private
 */
const addManualCandidate = asyncHandler(async (req: Request, res: Response) => {
    const teamId = req.params.id as string;

    const managerId = (req as any).user?._id;
    const roleId = req.body.roleId as string;
    const employeeId = req.body.employeeId as string;

    if (!roleId || !employeeId) throw new ApiError(400, "roleId and employeeId are required");

    const team = await findTeamById(teamId as string);
    if (!team) throw new ApiError(404, "Team not found");
    if (team.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");

    const role = await findRoleById(roleId as string);
    if (!role) throw new ApiError(404, "Role not found");
    if (role.project.toString() !== team.project.toString()) throw new ApiError(400, "Role mismatch");

    const employee = await Employee.findById(employeeId);
    if (!employee) throw new ApiError(404, "Employee not found");

    // 1. Update suggestions if not present
    let roleSuggestion = team.suggestions.find(s => s.role.toString() === roleId);
    if (!roleSuggestion) {
        const newSuggestion = { role: new Types.ObjectId(roleId), candidates: [] };
        team.suggestions.push(newSuggestion as any);
        // Find it again to get the reference in the array
        roleSuggestion = team.suggestions.find(s => s.role.toString() === roleId);
    }

    if (!roleSuggestion) throw new ApiError(500, "Failed to initialize role suggestion");

    const alreadyInSuggestions = roleSuggestion.candidates.some(c => c.employee.toString() === employeeId);
    if (!alreadyInSuggestions) {
        roleSuggestion.candidates.push({
            employee: new Types.ObjectId(employeeId),
            score: 100,
            aiConfidence: 100,
            reasoning: "Manually added by manager",
            selected: false
        } as any);
    }

    await team.save();

    // 2. Send individual invitation
    const existingActive = await findActiveInvitationForRole(teamId as string, roleId);
    if (existingActive) {
        throw new ApiError(400, "An invitation is already pending for this role. Cancel it before sending a new one.");
    }

    const allocationPercentage = req.body.allocationPercentage || 100;

    const project = await findProjectById(String(team.project));
    const invitation = await createInvitation({
        team: teamId,
        project: team.project,
        employee: employeeId,
        role: roleId,
        invitedBy: managerId,
        status: "PENDING",
        allocationPercentage,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
    });

    if (team.status === "DRAFT") {
        await updateTeamStatus(teamId, "INVITATIONS_SENT");
    }

    await createNotification({
        user: employeeId,
        type: "INVITATION",
        message: `You have been invited to join team "${team.name}" as ${role.roleName} for project "${project?.name || "Project"}".`,
        referenceId: invitation._id,
        metadata: {
            teamId: team._id,
            projectId: team.project,
            roleId: roleId,
            invitationId: invitation._id,
            projectName: project?.name,
            teamName: team.name,
            roleName: role.roleName
        }
    });

    await syncTeamStatus(teamId as string);

    // Return populated team for UI update
    const { default: TeamModel } = await import("#model/team.model.js");
    const populated = await TeamModel.findById(teamId)
        .populate('suggestions.role')
        .populate({
            path: 'suggestions.candidates.employee',
            select: 'name skills currentWorkloadPercentage performanceRating totalExperienceYears availabilityStatus'
        })
        .populate('members.employee')
        .populate('members.role')
        .populate('openRoles.role');

    return res.status(200).json(new ApiResponse(200, populated, "Candidate added and invitation sent successfully"));
});


// Alias to avoid shadowing the repository import
const updateTeamStatusController = updateTeamStatusHandler;

export {
    createDraftTeam,
    getDraftTeams,
    updateDraftTeam,
    deleteDraftTeam,
    getTeamById,
    generateRoleSuggestions,
    selectCandidate,
    updateTeamStatusController as updateTeamStatus,
    analyzeTeamRisk,
    addOpenRole,
    removeOpenRole,
    getTeamStats,
    addManualCandidate
};