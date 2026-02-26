import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { validateObjectId } from "#utils/validate.js";
import {
    findRoleById,
    findRolesByProject,
    createRole as createRoleInDb,
    findMemberTeamForProject,
    findTeamForProject
} from "#repository/role.repository.js";
import { findProjectById } from "#repository/project.repository.js";
import { createNotification } from "#repository/notification.repository.js";

/**
 * @description Create a new role for a project
 * @route POST /api/roles
 * @access Manager
 */
export const createRole = asyncHandler(async (req: Request, res: Response) => {
    const { projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel } = req.body;
    const managerId = (req as any).user?._id;

    if (!projectId || !roleName) {
        throw new ApiError(400, "projectId and roleName are required");
    }
    if (!requiredSkills?.length) {
        throw new ApiError(400, "requiredSkills is required");
    }

    const projectObjectId = validateObjectId(projectId, "Project ID");
    const project = await findProjectById(String(projectObjectId));
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== String(managerId)) {
        throw new ApiError(403, "Not authorized to add roles to this project");
    }

    const role = await createRoleInDb({ project: projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel });

    return res.status(201).json(new ApiResponse(201, role, "Role created successfully"));
});

/**
 * @description Get roles by project
 * @route GET /api/roles/:projectId
 * @access Manager|Employee
 */
export const getRolesByProject = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    const projectObjectId = validateObjectId(projectId as string, "Project ID");

    const project = await findProjectById(String(projectObjectId));
    if (!project) throw new ApiError(404, "Project not found");

    if (userRole === "Manager") {
        if (project.manager.toString() !== String(userId)) throw new ApiError(403, "Not authorized");
    } else if (userRole === "Employee") {
        const team = await findMemberTeamForProject(String(projectId), String(userId));
        if (!team) throw new ApiError(403, "Not authorized to view roles for this project");
    }

    const roles = await findRolesByProject(String(projectId));
    return res.status(200).json(new ApiResponse(200, roles, "Roles fetched successfully"));
});

/**
 * @description Update a role
 * @route PUT /api/roles/:roleId
 * @access Manager
 */
export const updateRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: roleId } = req.params;
    const managerId = (req as any).user?._id;

    const role = await findRoleById(roleId as string);

    if (!role) throw new ApiError(404, "Role not found");

    const project = await findProjectById(String(role.project));
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");

    if (req.body.roleName) role.roleName = req.body.roleName;
    if (req.body.description) role.description = req.body.description;
    if (req.body.requiredSkills) role.requiredSkills = req.body.requiredSkills;
    if (req.body.numberOfPositions) role.numberOfPositions = req.body.numberOfPositions;
    if (req.body.priorityLevel) role.priorityLevel = req.body.priorityLevel;

    await role.save();
    return res.status(200).json(new ApiResponse(200, role, "Role updated successfully"));
});

/**
 * @description Delete a role
 * @route DELETE /api/roles/:roleId
 * @access Manager
 */
export const deleteRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: roleId } = req.params;
    const managerId = (req as any).user?._id;

    const role = await findRoleById(roleId as string);

    if (!role) throw new ApiError(404, "Role not found");

    const project = await findProjectById(String(role.project));
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== String(managerId)) throw new ApiError(403, "Not authorized");

    const confirmedTeam = await findTeamForProject(String(role.project), "CONFIRMED");
    if (confirmedTeam) throw new ApiError(400, "Cannot delete role after team confirmation");

    await role.deleteOne();
    return res.status(200).json(new ApiResponse(200, null, "Role deleted successfully"));
});

/**
 * @description Suggest a new role for a project (by Employee)
 * @route POST /api/roles/suggest
 * @access Employee
 */
export const suggestRole = asyncHandler(async (req: Request, res: Response) => {
    const { projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel } = req.body;
    const employeeId = (req as any).user?._id;
    const employeeName = (req as any).user?.name || "An employee";

    if (!projectId || !roleName) {
        throw new ApiError(400, "projectId and roleName are required");
    }

    const project = await findProjectById(String(projectId));
    if (!project) throw new ApiError(404, "Project not found");

    await createNotification({
        user: project.manager,
        type: "ROLE_SUGGESTION",
        message: `${employeeName} suggested a new role: ${roleName} for project "${project.name}"`,
        metadata: { projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel, suggestedBy: employeeId }
    });

    return res.status(200).json(new ApiResponse(200, null, "Role suggestion sent to manager"));
});
