import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import Project from "#model/project.model.js";
import Role from "#model/role.model.js";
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

    // 2️⃣ Call AI Service
    let aiResponse;
    try {
        aiResponse = await aiService.generateRoles(project);
    } catch (error) {
        throw new ApiError(500, `AI role generation failed ${error}`);
    }

    if (!aiResponse?.roles || !Array.isArray(aiResponse.roles)) {
        throw new ApiError(500, "Invalid AI response format");
    }

    // 3️⃣ Validate & Sanitize AI Output (cap at 10)
    const sanitized = aiResponse.roles.slice(0, 10).map((role: any) => {
        if (!role.roleName) {
            throw new ApiError(400, "AI returned invalid role without roleName");
        }
        return {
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
        };
    });

    // 4️⃣ Fetch existing roles for this project to detect duplicates
    const existingRoles = await Role.find({ project: project._id }).lean();
    const existingNames = new Set(
        existingRoles.map((r: any) => r.roleName.trim().toLowerCase())
    );

    // Split: new vs already-stored
    const toInsert = sanitized.filter(
        (r: any) => !existingNames.has(r.roleName.trim().toLowerCase())
    );
    const skipped = sanitized.filter(
        (r: any) => existingNames.has(r.roleName.trim().toLowerCase())
    );

    // 5️⃣ Insert only new roles
    const createdRoles = toInsert.length > 0
        ? await Role.insertMany(toInsert)
        : [];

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

    // 6️⃣ Full response: newly created + already-existing duplicates
    const alreadyExisting = existingRoles.filter(
        (r: any) => skipped.some(
            (s: any) => s.roleName.trim().toLowerCase() === r.roleName.trim().toLowerCase()
        )
    );

    const fullRoleList = [...createdRoles, ...alreadyExisting];

    const message = skipped.length > 0
        ? `Roles generated. ${createdRoles.length} new role(s) created, ${skipped.length} duplicate(s) skipped.`
        : `${createdRoles.length} role(s) generated successfully using AI`;

    return res.status(201).json(
        new ApiResponse(201, {
            roles: fullRoleList,
            created: createdRoles.length,
            skipped: skipped.length,
            skippedNames: skipped.map((r: any) => r.roleName)
        }, message)
    );
}
);

export { aiGenerateRoles };