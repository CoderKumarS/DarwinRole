import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import Team from "#model/team.model.js";
import { Invitation } from "#model/invitation.model.js";
import { Notification } from "#model/notification.model.js";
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
    const team = await Team.findById(teamId);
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
    // Find the member entry for this role (which should be the rejected one)
    const memberIndex = team.members.findIndex(m => m.role.toString() === roleId.toString());

    if (memberIndex === -1) {
        throw new ApiError(400, "Role not found in team members");
    }

    // Remove old member and add new one
    // We keep the same allocation percentage
    const memberToUpdate = team.members[memberIndex];

    if (!memberToUpdate) {
        throw new ApiError(500, "Member not found at index");
    }

    // Update the member in place
    memberToUpdate.employee = new Types.ObjectId(candidateId);

    // 5. Update Team Status
    // If it was FAILED, move it back to INVITATIONS_SENT
    if (team.status === "FAILED") {
        team.status = "INVITATIONS_SENT";
    }

    await team.save();

    // 6. Create New Invitation
    const newInvitation = await Invitation.create({
        team: team._id,
        role: new Types.ObjectId(roleId),
        employee: new Types.ObjectId(candidateId),
        invitedBy: managerId,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) // 48 hours
    });

    // 7. Resolve Notification (if provided)
    if (notificationId) {
        await Notification.findByIdAndUpdate(notificationId, { isRead: true });
    }

    return res.status(200).json(
        new ApiResponse(200, { invitation: newInvitation, team }, "Fallback candidate invited successfully")
    );
});
