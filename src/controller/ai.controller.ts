import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import Project from "#model/project.model.js";
import Role from "#model/role.model.js";
import { aiService } from "#service/ai/ai.service.js";

const aiGenerateRoles = asyncHandler(
    async (req: Request, res: Response) => {
        const { id: projectId } = req.params;
        const managerId = (req as any).user?._id;

        if (!managerId) {
            throw new ApiError(401, "Unauthorized");
        }

        // 1️  Fetch Project
        const project = await Project.findById(projectId);

        if (!project) {
            throw new ApiError(404, "Project not found");
        }

        // Optional: Ensure only project creator/manager can generate roles
        if (project.manager?.toString() !== managerId.toString()) {
            throw new ApiError(403, "Not authorized to generate roles for this project");
        }

        // 2️  Call AI Service
        let aiResponse;

        try {
            aiResponse = await aiService.generateRoles(project);
        } catch (error) {
            throw new ApiError(500, `AI role generation failed ${error}`);
        }

        if (!aiResponse?.roles || !Array.isArray(aiResponse.roles)) {
            throw new ApiError(500, "Invalid AI response format");
        }

        // 3️  Validate & Sanitize AI Output
        const rolesToInsert = aiResponse.roles.slice(0, 10).map((role: any) => {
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

        // 4️ Insert Roles
        const createdRoles = await Role.insertMany(rolesToInsert);

        return res.status(201).json(
            new ApiResponse(
                201,
                createdRoles,
                "Roles generated successfully using AI"
            )
        );
    }
);
export { aiGenerateRoles }