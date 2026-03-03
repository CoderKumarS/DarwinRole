import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import Project from "#model/project.model.js";
import Role from "#model/role.model.js";
import Team from "#model/team.model.js";
import { aiService } from "#service/ai/ai.service.js";
import { aiUsageService } from "#service/ai/usage.service.js";

const aiGenerateRoles = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    const managerId = (req as any).user?._id;

    if (!managerId) {
        throw new ApiError(401, "Unauthorized");
    }

    // 1️⃣ Fetch Project
    const project = await Project.findById(projectId);
    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    if (project.manager?.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to generate roles for this project");
    }

    // 2️⃣ Fetch ALL relevant roles for keyword/skill context
    const allExistingRoles = await Role.find({}).lean();

    // 3️⃣ Call AI Service with project and existing roles
    const { name: teamName, teamType, teamId } = req.body;
    let aiResponse;
    try {
        aiResponse = await aiService.generateRoles(project, allExistingRoles, teamName, teamType);
    } catch (error) {
        throw new ApiError(500, `AI role generation failed ${error}`);
    }

    if (!aiResponse || (!aiResponse.recommendedExistingRoleIds && !aiResponse.newRoles)) {
        throw new ApiError(500, "Invalid AI response format");
    }

    // 4️⃣ Process Recommended Existing Roles
    const recommendedExistingRoles = allExistingRoles.filter(r =>
        aiResponse.recommendedExistingRoleIds?.includes(String(r._id))
    );

    // 5️⃣ Process New Roles (Sanitize and Insert)
    const newRolesToCreate = (aiResponse.newRoles || []).slice(0, 10).map((role: any) => ({
        project: project._id,
        roleName: role.roleName,
        description: role.description || "",
        requiredSkills: Array.isArray(role.requiredSkills)
            ? role.requiredSkills.map((skill: any) => ({
                skillName: skill.skillName,
                minimumLevel: Math.min(Math.max(skill.minimumLevel || 1, 1), 5),
            }))
            : [],
        numberOfPositions: role.numberOfPositions || 1,
        priorityLevel: role.priorityLevel || 1,
    }));

    // Filter out duplicates (by name) just in case AI suggested something that exists for THIS project
    const projectExistingRoles = await Role.find({ project: project._id }).lean();
    const projectExistingNames = new Set(projectExistingRoles.map(r => r.roleName.toLowerCase().trim()));

    const finalizedNewRoles = newRolesToCreate.filter((r: any) => !projectExistingNames.has(r.roleName.toLowerCase().trim()));

    const createdRoles = finalizedNewRoles.length > 0
        ? await Role.insertMany(finalizedNewRoles)
        : [];

    // Combine for response context
    const fullRoleList = [...createdRoles, ...recommendedExistingRoles];

    // 6️⃣ If teamId provided, update team suggestions
    let updatedTeam = null;
    if (teamId) {
        const team = await Team.findOne({ _id: teamId, project: projectId as any });
        if (team) {
            team.suggestions = fullRoleList.map(r => ({
                role: r._id as any,
                candidates: []
            }));
            await (team as any).save();
            updatedTeam = await Team.findById(teamId)
                .populate('members.employee')
                .populate('members.role')
                .populate('openRoles.role')
                .populate('suggestions.role')
                .populate('suggestions.candidates.employee');
        }
    }

    // Track usage (fire-and-forget)
    aiUsageService.trackUsage({
        projectId: String(projectId),
        tenantId: String(managerId),
        serviceProvider: 'gemini',
        feature: 'role_generation',
        tokensInput: 0,
        tokensOutput: 0,
        model: 'gemini-flash-latest',
        status: 'success'
    });

    const message = `${createdRoles.length} new role(s) created, ${recommendedExistingRoles.length} existing role(s) recommended.`;

    return res.status(201).json(
        new ApiResponse(201, {
            roles: fullRoleList,
            team: updatedTeam,
            created: createdRoles.length,
            recommended: recommendedExistingRoles.length
        }, message)
    );
}
);

export { aiGenerateRoles };