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
        const team = await Team.findById(invitation.team);
        if (team) {
            team.status = "FAILED";

            // REMOVE MEMBER from team.members on rejection
            const memberIndex = team.members.findIndex(m => m.employee.toString() === invitation.employee.toString());
            if (memberIndex !== -1) {
                team.members.splice(memberIndex, 1);
            }

            await team.save();

            // FALLBACK LOGIC: Find next best candidate
            // 1. Get the role of the rejected employee
            const roleId = invitation.role;

            // 2. Find suggestions for this role
            const roleSuggestion = team.suggestions.find(s => s.role.toString() === roleId.toString());

            if (roleSuggestion) {
                // 3. Filter out already invited candidates (including the one who just rejected)
                // We need to fetch all invitations for this team and role to know who was already invited
                const previousInvites = await Invitation.find({
                    team: team._id,
                    role: roleId
                }).select('employee');

                const invitedEmployeeIds = previousInvites.map(i => i.employee.toString());

                // 4. Find highest scoring candidate NOT in invited list
                const nextBestCandidate = roleSuggestion.candidates
                    .sort((a, b) => b.score - a.score) // Descending score
                    .find(c => !invitedEmployeeIds.includes(c.employee.toString()));

                if (nextBestCandidate) {
                    // 5. Create Notification for Manager
                    const { Notification } = await import("#model/notification.model.js");
                    const { default: Employee } = await import("#model/employee.model.js");
                    const candidateInfo = await Employee.findById(nextBestCandidate.employee).select('name');
                    const rejectorInfo = await Employee.findById(invitation.employee).select('name');

                    await Notification.create({
                        user: team.manager,
                        type: "FALLBACK_SUGGESTION",
                        message: `Invitation rejected by ${rejectorInfo?.name || 'Candidate'}. Recommended fallback: ${candidateInfo?.name || 'New Candidate'} (Score: ${nextBestCandidate.score}).`,
                        referenceId: team._id,
                        metadata: {
                            teamId: team._id,
                            roleId: roleId,
                            rejectedInvitationId: invitation._id,
                            suggestedCandidateId: nextBestCandidate.employee,
                            score: nextBestCandidate.score
                        }
                    });
                }
            }
        }
    }

    return res.status(200).json(
        new ApiResponse(200, invitation, `Invitation ${status.toLowerCase()} successfully`)
    );
});

/**
 * @desc Send an individual invitation
 * @route POST /api/v1/invitations/individual
 * @access Manager
 */
export const sendIndividualInvitation = asyncHandler(async (req: Request, res: Response) => {
    const { teamId, employeeId, roleId } = req.body;
    const managerId = (req as any).user?._id;

    if (!teamId || !employeeId || !roleId) {
        throw new ApiError(400, "teamId, employeeId, and roleId are required");
    }

    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, "Team not found");

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    // Check if an invitation already exists for this role in this team
    const existingActive = await Invitation.findOne({
        team: teamId,
        role: roleId,
        status: "PENDING"
    });

    if (existingActive) {
        throw new ApiError(400, "An invitation is already pending for this role. Cancel it before sending a new one.");
    }

    const invitation = await Invitation.create({
        team: teamId,
        employee: employeeId,
        role: roleId,
        invitedBy: managerId,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
    });

    // Update team status if it was DRAFT
    if (team.status === "DRAFT") {
        team.status = "INVITATIONS_SENT";
        await team.save();
    }

    return res.status(201).json(
        new ApiResponse(201, invitation, "Invitation sent successfully")
    );
});

/**
 * @desc Get invitations for a team
 * @route GET /api/v1/invitations/team/:teamId
 * @access Manager
 */
export const getInvitationsByTeam = asyncHandler(async (req: Request, res: Response) => {
    const { teamId } = req.params;
    const managerId = (req as any).user?._id;

    const team = await Team.findById(teamId);
    if (!team) throw new ApiError(404, "Team not found");

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    const invitations = await Invitation.find({ team: teamId as any })
        .populate("employee", "name email avatar")
        .populate("role", "roleName");

    return res.status(200).json(
        new ApiResponse(200, invitations, "Invitations fetched successfully")
    );
});