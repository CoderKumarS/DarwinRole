import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import Project from "#model/project.model.js";
import Role from "#model/role.model.js";
import Team from "#model/team.model.js";
import { aiService } from "#service/ai/ai.service.js";
import { aiUsageService } from "#service/ai/usage.service.js";
import { RecommendationService } from "#service/recommendation.service.js";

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

    // 4️⃣ Process Recommended Existing Roles (Clone if from another project)
    const rawRecommendedRoles = allExistingRoles.filter(r =>
        aiResponse.recommendedExistingRoleIds?.includes(String(r._id))
    );

    const projectExistingRoles = await Role.find({ project: projectId as any }).lean();
    const projectExistingNames = new Map(projectExistingRoles.map(r => [r.roleName.toLowerCase().trim(), r]));

    const recommendedExistingRoles = [];
    const rolesToClone = [];

    for (const r of rawRecommendedRoles) {
        if (String(r.project) === String(projectId)) {
            recommendedExistingRoles.push(r);
        } else {
            // It's from another project. Check if a role with same name already exists in THIS project.
            const existing = projectExistingNames.get(r.roleName.toLowerCase().trim());
            if (existing) {
                recommendedExistingRoles.push(existing);
            } else {
                // Prepare for cloning
                rolesToClone.push({
                    project: project._id,
                    roleName: r.roleName,
                    description: r.description,
                    requiredSkills: r.requiredSkills,
                    numberOfPositions: r.numberOfPositions,
                    priorityLevel: r.priorityLevel
                });
            }
        }
    }

    const clonedRoles = rolesToClone.length > 0 ? await Role.insertMany(rolesToClone) : [];
    const allProjectRoles = [...recommendedExistingRoles, ...clonedRoles];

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

    // Re-check existing names including recently cloned ones
    const currentProjectNames = new Set([
        ...projectExistingNames.keys(),
        ...clonedRoles.map(r => r.roleName.toLowerCase().trim())
    ]);

    const finalizedNewRoles = newRolesToCreate.filter((r: any) => !currentProjectNames.has(r.roleName.toLowerCase().trim()));

    const createdRoles = finalizedNewRoles.length > 0
        ? await Role.insertMany(finalizedNewRoles)
        : [];

    // Combine for response context
    const fullRoleList = [...createdRoles, ...allProjectRoles];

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

            // 🚀 Trigger automatic employee suggestions for each recommended/created role
            // for (const r of fullRoleList) {
            //     RecommendationService.runEmployeeSuggestion(String(teamId), String(r._id), String(managerId));
            // }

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

    const message = `${createdRoles.length} new role(s) created, ${clonedRoles.length} role(s) cloned, ${recommendedExistingRoles.length} existing role(s) reused.`;

    return res.status(201).json(
        new ApiResponse(201, {
            roles: fullRoleList,
            team: updatedTeam,
            created: createdRoles.length + clonedRoles.length,
            recommended: recommendedExistingRoles.length
        }, message)
    );
}
);

export { aiGenerateRoles };