import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { findTeamById } from "#repository/team.repository.js";
import { createInvitation } from "#repository/invitation.repository.js";
import { markAsRead, createNotification } from "#repository/notification.repository.js";
import { findEmployeeById } from "#repository/employee.repository.js";
import { findProjectById } from "#repository/project.repository.js";
import { findRoleById } from "#repository/role.repository.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { Types } from "mongoose";

/**
 * @desc Trigger fallback: Replace rejected member with next best candidate
 * @route POST /api/v1/teams/:id/fallback
 * @access Manager
 */
export const triggerFallback = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const { roleId, candidateId, notificationId } = req.body;
    const managerId = (req as any).user?._id;

    // 1. Fetch Team
    const team = await findTeamById(teamId as string);

    if (!team) {
        throw new ApiError(404, "Team not found");
    }

    // 2. Validate Manager
    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to modify this team");
    }

    // 3. Validate Inputs
    if (!roleId || !candidateId) {
        throw new ApiError(400, "roleId and candidateId are required");
    }

    // 4. Update Team Member
    // Find the member entry for this role (might be missing if removed on rejection)
    const memberIndex = team.members.findIndex(m => m.role.toString() === roleId.toString());

    if (memberIndex !== -1 && team.members && team.members[memberIndex]) {
        // Update the member in place
        team.members[memberIndex].employee = new Types.ObjectId(candidateId);
    } else if (team.members) {

        // Add as a new member entry for this role
        team.members.push({
            employee: new Types.ObjectId(candidateId),
            role: new Types.ObjectId(roleId),
            allocationPercentage: 100 // Default to 100% for fallbacks
        });
    }


    // 5. Update Team Status
    // If it was FAILED, move it back to INVITATIONS_SENT
    if (team.status === "FAILED") {
        team.status = "INVITATIONS_SENT";
    }

    await team.save();

    const newInvitation = await createInvitation({
        team: team._id,
        project: team.project, // Mandatory project reference
        role: new Types.ObjectId(roleId),
        employee: new Types.ObjectId(candidateId),
        invitedBy: managerId,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) // 48 hours
    });

    // 6.1 Notify Candidate
    const projectDoc = await findProjectById(String(team.project));
    const roleDoc = await findRoleById(String(roleId));

    await createNotification({
        user: new Types.ObjectId(candidateId),
        type: "INVITATION",
        message: `Recommendation: You have been selected for team "${team.name}" as ${roleDoc?.roleName || "a member"} for project "${projectDoc?.name || "Project"}".`,
        referenceId: newInvitation._id,
        metadata: {
            teamId: team._id,
            projectId: team.project,
            roleId: roleId,
            invitationId: newInvitation._id,
            projectName: projectDoc?.name,
            teamName: team.name,
            roleName: roleDoc?.roleName
        }
    });

    // 7. Resolve Notification (if provided)
    if (notificationId) {
        await markAsRead(notificationId);
    }

    return res.status(200).json(
        new ApiResponse(200, { invitation: newInvitation, team }, "Fallback candidate invited successfully")
    );
});
