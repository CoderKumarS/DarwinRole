import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import Team from "#model/team.model.js";
import { Invitation } from "#model/invitation.model.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { Types } from "mongoose";

/**
 * @desc Send invitations to all members in a draft team
 * @route POST /api/v1/teams/:id/send-invitations
 * @access Manager
 */
export const sendInvitations = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;

    // 1. Fetch Team
    const team = await Team.findById(teamId);
    if (!team) {
        throw new ApiError(404, "Team not found");
    }

    // 2. Validate Manager
    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to send invitations for this team");
    }

    // 3. Validate Team Status
    if (team.status !== "DRAFT") {
        throw new ApiError(400, "Invitations can only be sent for DRAFT teams");
    }

    // 4. Validate Team Members
    if (team.members.length === 0) {
        throw new ApiError(400, "Team must have members selected before sending invitations");
    }

    // 5. Create Invitations
    const invitations = await Promise.all(
        team.members.map(async (member) => {
            // Check if invitation already exists (optional but good for idempotency)
            const existing = await Invitation.findOne({
                team: team._id,
                employee: member.employee,
                status: "PENDING"
            });

            if (existing) return existing;

            return await Invitation.create({
                team: team._id,
                role: member.role,
                employee: member.employee,
                invitedBy: managerId,
                status: "PENDING",
                expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) // 48 hours expiry
            });
        })
    );

    // 6. Update Team Status
    team.status = "INVITATIONS_SENT";
    await team.save();

    // 7. (Future) Trigger Notifications/Email via Redis Queue

    return res.status(200).json(
        new ApiResponse(200, { invitations, teamStatus: team.status }, "Invitations sent successfully")
    );
});

/**
 * @desc Respond to an invitation (Accept/Reject)
 * @route POST /api/v1/invitations/:id/respond
 * @access Employee
 */
export const respondToInvitation = asyncHandler(async (req: Request, res: Response) => {
    const { id: invitationId } = req.params;
    const { status } = req.body; // "ACCEPTED" | "REJECTED"
    const userId = (req as any).user?._id;

    if (!["ACCEPTED", "REJECTED"].includes(status)) {
        throw new ApiError(400, "Invalid status. Must be ACCEPTED or REJECTED");
    }

    // 1. Find Invitation
    const invitation = await Invitation.findById(invitationId);
    if (!invitation) {
        throw new ApiError(404, "Invitation not found");
    }

    // 2. Validate User
    if (invitation.employee.toString() !== userId.toString()) {
        throw new ApiError(403, "Not authorized to respond to this invitation");
    }

    // 3. Validate Status
    if (invitation.status !== "PENDING") {
        throw new ApiError(400, `Invitation is already ${invitation.status}`);
    }

    // 4. Update Invitation
    invitation.status = status;
    invitation.respondedAt = new Date();
    await invitation.save();

    // 5. Check Team Status (If Accepted)
    if (status === "ACCEPTED") {
        const teamId = invitation.team;

        // Check if all members have accepted
        const pendingInvitations = await Invitation.countDocuments({
            team: teamId,
            status: "PENDING"
        });

        const rejectedInvitations = await Invitation.countDocuments({
            team: teamId,
            status: "REJECTED"
        });

        if (pendingInvitations === 0 && rejectedInvitations === 0) {
            // All accepted!
            await Team.findByIdAndUpdate(teamId, { status: "CONFIRMED" });
        } else if (rejectedInvitations > 0) {
            // If any rejected, team might need attention, but we don't auto-fail yet
            // Maybe set to WAITING or keep as INVITATIONS_SENT logic
            // For now, let's keep it simple. If all are resolved (no pending), we can see.
            // But the requirement says: "If REJECTED -> team.status = FAILED"
            await Team.findByIdAndUpdate(teamId, { status: "FAILED" });
        }
    } else if (status === "REJECTED") {
        // Immediate fail on rejection as per requirement
        await Team.findByIdAndUpdate(invitation.team, { status: "FAILED" });
    }

    return res.status(200).json(
        new ApiResponse(200, invitation, `Invitation ${status.toLowerCase()} successfully`)
    );
});