import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { validateObjectId } from "#utils/validate.js";
import Role from "#model/role.model.js";
import Project from "#model/project.model.js";
import Team from "#model/team.model.js";

/**
 * @description Create a new role for a project
 * @route POST /api/roles
 * @access Private
 */
export const createRole = asyncHandler(async (req: Request, res: Response) => {
    const { projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel } = req.body;
    const managerId = (req as any).user?._id;

    if (!projectId || !roleName) {
        throw new ApiError(400, "projectId, roleName and requiredSkills are required");
    }
    if (requiredSkills.length === 0) {
        throw new ApiError(400, "requiredSkills is required");
    }
    if (typeof projectId !== 'string') {
        throw new ApiError(400, "Invalid Project ID format");
    }

    const projectObjectId = validateObjectId(projectId, "Project ID");
    const project = await Project.findById(projectObjectId);
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to add roles to this project");
    }

    const role = await Role.create({
        project: projectId,
        roleName,
        description,
        requiredSkills,
        numberOfPositions,
        priorityLevel,
    });

    return res.status(201).json(
        new ApiResponse(201, role, "Role created successfully")
    );
});


/**
 * @description Get roles by project
 * @route GET /api/roles/:projectId
 * @access Private
 */
export const getRolesByProject = asyncHandler(async (req: Request, res: Response) => {
    const { id: projectId } = req.params;
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    if (typeof projectId !== 'string') {
        throw new ApiError(400, "Invalid Project ID format");
    }

    const projectObjectId = validateObjectId(projectId, "Project ID");
    const project = await Project.findById(projectObjectId);
    if (!project) throw new ApiError(404, "Project not found");

    if (userRole === "Manager") {
        if (project.manager.toString() !== userId.toString()) {
            throw new ApiError(403, "Not authorized");
        }
    } else if (userRole === "Employee") {
        const team = await Team.findOne({
            project: projectId,
            "members.employee": userId
        });
        if (!team) {
            throw new ApiError(403, "Not authorized to view roles for this project");
        }
    }

    const roles = await Role.find({ project: projectId as string });

    return res.status(200).json(
        new ApiResponse(200, roles, "Roles fetched successfully")
    );
});


/**
 * @description Update a role
 * @route PUT /api/roles/:roleId
 * @access Private
 */
export const updateRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: roleId } = req.params;
    const managerId = (req as any).user?._id;

    const role = await Role.findById(roleId);
    if (!role) throw new ApiError(404, "Role not found");

    const project = await Project.findById(role.project);
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    if (req.body.roleName) role.roleName = req.body.roleName;
    if (req.body.description) role.description = req.body.description;
    if (req.body.requiredSkills) role.requiredSkills = req.body.requiredSkills;
    if (req.body.numberOfPositions) role.numberOfPositions = req.body.numberOfPositions;
    if (req.body.priorityLevel) role.priorityLevel = req.body.priorityLevel;

    await role.save();

    return res.status(200).json(
        new ApiResponse(200, role, "Role updated successfully")
    );
});


/**
 * @description Delete a role
 * @route DELETE /api/roles/:roleId
 * @access Private
 * Cannot delete if any CONFIRMED team exists for the project
 */
export const deleteRole = asyncHandler(async (req: Request, res: Response) => {
    const { id: roleId } = req.params;
    const managerId = (req as any).user?._id;

    const role = await Role.findById(roleId);
    if (!role) throw new ApiError(404, "Role not found");

    const project = await Project.findById(role.project);
    if (!project) throw new ApiError(404, "Project not found");

    if (project.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    const confirmedTeam = await Team.findOne({
        project: role.project,
        status: "CONFIRMED",
    });

    if (confirmedTeam) {
        throw new ApiError(400, "Cannot delete role after team confirmation");
    }

    await role.deleteOne();

    return res.status(200).json(
        new ApiResponse(200, null, "Role deleted successfully")
    );
});

/**
 * @description Suggest a new role for a project (by Employee)
 * @route POST /api/roles/suggest
 * @access Private
 */
export const suggestRole = asyncHandler(async (req: Request, res: Response) => {
    const { projectId, roleName, description, requiredSkills, numberOfPositions, priorityLevel } = req.body;
    const employeeId = (req as any).user?._id;
    const employeeName = (req as any).user?.name || "An employee";

    if (!projectId || !roleName) {
        throw new ApiError(400, "projectId and roleName are required");
    }

    const project = await Project.findById(projectId);
    if (!project) throw new ApiError(404, "Project not found");

    // Create a notification for the manager
    const { Notification } = await import("#model/notification.model.js");

    await Notification.create({
        user: project.manager,
        type: "ROLE_SUGGESTION",
        message: `${employeeName} suggested a new role: ${roleName} for project "${project.name}"`,
        metadata: {
            projectId,
            roleName,
            description,
            requiredSkills,
            numberOfPositions,
            priorityLevel,
            suggestedBy: employeeId
        }
    });

    return res.status(200).json(
        new ApiResponse(200, null, "Role suggestion sent to manager")
    );
});
