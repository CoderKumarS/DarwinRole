import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { findTeamById, updateTeamStatus } from "#repository/team.repository.js";
import {
    createInvitation,
    findPendingInvitation,
    getInvitationById,
    updateInvitationStatus,
    findInvitationsByTeamAndRole,
    getInvitationsByTeam as getInvitationsByTeamRepo,
    findActiveInvitationForRole
} from "#repository/invitation.repository.js";
import { ApiError } from "#utils/apiError.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { Types } from "mongoose";
import { findProjectById } from "#repository/project.repository.js";
import { createNotification, stampInvitationStatusOnNotification } from "#repository/notification.repository.js";

import { findRoleById } from "#repository/role.repository.js";
import { findEmployeeById } from "#repository/employee.repository.js";
import { syncTeamStatus } from "#service/lifecycle.service.js";

/**
 * @desc Send invitations to all members in a draft team
 * @route POST /api/v1/teams/:id/send-invitations
 * @access Manager
 */
export const sendInvitations = asyncHandler(async (req: Request, res: Response) => {
    const { id: teamId } = req.params;
    const managerId = (req as any).user?._id;

    // 1. Fetch Team
    const team = await findTeamById(teamId as string);


    if (!team) {
        throw new ApiError(404, "Team not found");
    }

    // 2. Validate Manager
    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized to send invitations for this team");
    }

    // 3. Validate Team Status
    if (team.status !== "DRAFT" && team.status !== "INVITATIONS_SENT") {
        throw new ApiError(400, "Invitations can only be sent for DRAFT teams or teams that have not yet sent invitations");
    }

    // 4. Validate Team Members
    if (team.members.length === 0) {
        throw new ApiError(400, "Team must have members selected before sending invitations");
    }

    // 5. Fetch Project for notification message
    const project = await findProjectById(String(team.project));
    const projectName = project?.name || "New Project";

    // 5. Create Invitations
    const invitations = await Promise.all(
        team.members.map(async (member) => {

            // Check if invitation already exists (optional but good for idempotency)
            const existing = await findPendingInvitation(String(team._id), String(member.employee));

            if (existing) return existing;

            const invitation = await createInvitation({
                team: team._id,
                project: team.project, // Mandatory project reference
                role: member.role,
                employee: member.employee,
                invitedBy: managerId,
                status: "PENDING",
                expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000) // 48 hours expiry
            });

            // Create notification for employee
            const role = await findRoleById(String(member.role));
            await createNotification({
                user: member.employee,
                type: "INVITATION",
                message: `You have been invited to join team "${team.name}" as ${role?.roleName || "a member"} for project "${projectName}".`,
                referenceId: invitation._id,
                metadata: {
                    teamId: team._id,
                    projectId: team.project,
                    roleId: member.role,
                    invitationId: invitation._id,
                    projectName,
                    teamName: team.name,
                    roleName: role?.roleName
                }
            });

            return invitation;
        })
    );

    // 6. Update Team Status

    await updateTeamStatus(teamId as string, "INVITATIONS_SENT");

    // Re-evaluate team status
    if (teamId) {
        await syncTeamStatus(teamId as string);
    }

    return res.status(200).json(
        new ApiResponse(200, { invitations, teamStatus: "INVITATIONS_SENT" }, "Invitations sent successfully")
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
    const invitation = await getInvitationById(invitationId as string);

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
    if (!invitationId) throw new ApiError(400, "Invitation ID is missing");
    const updatedInvitation = await updateInvitationStatus(invitationId as string, status);

    // Stamp the response status into the employee's INVITATION notification metadata
    // so the frontend can show the correct disabled button state on next page load.
    await stampInvitationStatusOnNotification(invitationId as string, status).catch(() => {
        // Non-critical — don't fail the response if this fails
    });

    // 4.1 Notify Manager on Acceptance
    if (status === "ACCEPTED") {
        const team = await findTeamById(String(invitation.team));
        const employee = await findEmployeeById(String(invitation.employee));
        const role = await findRoleById(String(invitation.role));
        const project = await findProjectById(String(team?.project));

        if (team && employee) {
            // ENSURE MEMBER IS IN team.members (Persistence Fix)
            const isMember = team.members.some(m => m.employee.toString() === employee._id.toString());
            if (!isMember) {
                team.members.push({
                    employee: employee._id as any,
                    role: invitation.role as any,
                    allocationPercentage: 100 // Default allocation
                });
                await team.save();
            }

            await createNotification({
                user: team.manager,
                type: "TEAM_UPDATE",
                message: `${employee.name} has accepted the invitation to join team "${team.name}" as ${role?.roleName || "a member"} for project "${project?.name || 'Project'}".`,
                referenceId: team._id,
                metadata: {
                    teamId: team._id,
                    projectId: team.project,
                    employeeId: employee._id,
                    roleId: invitation.role,
                    invitationId: invitation._id
                }
            });
        }
    }

    // 5. Sync Team Status & Fallback Logic
    if (status === "REJECTED") {
        const team = await findTeamById(String(invitation.team));
        if (team) {
            team.status = "FAILED";
            // REMOVE MEMBER from team.members on rejection
            const memberIndex = team.members.findIndex(m => m.employee.toString() === invitation.employee.toString());
            if (memberIndex !== -1) {
                team.members.splice(memberIndex, 1);
            }
            await team.save();

            // FALLBACK LOGIC: Find next best candidate
            const roleId = invitation.role;
            const roleSuggestion = team.suggestions.find((s: any) => s.role.toString() === roleId.toString());

            if (roleSuggestion) {
                const previousInvites = await findInvitationsByTeamAndRole(String(team._id), String(roleId));

                const invitedEmployeeIds = previousInvites.map((i: any) => i.employee.toString());

                const nextBestCandidate = roleSuggestion.candidates
                    .sort((a: any, b: any) => (b.score || 0) - (a.score || 0))
                    .find((c: any) => !invitedEmployeeIds.includes(c.employee.toString()));

                if (nextBestCandidate) {
                    const candidateInfo = await findEmployeeById(String(nextBestCandidate.employee));
                    const rejectorInfo = await findEmployeeById(String(invitation.employee));
                    const project = await findProjectById(String(team.project));
                    const role = await findRoleById(String(invitation.role));

                    await createNotification({
                        user: team.manager,
                        type: "FALLBACK_SUGGESTION",
                        message: `Invitation rejected by ${rejectorInfo?.name || 'Candidate'} for role ${role?.roleName || 'Member'} in project "${project?.name || 'Project'}". Recommended fallback: ${candidateInfo?.name || 'New Candidate'} (Score: ${nextBestCandidate.score.toFixed(1)}).`,
                        referenceId: team._id,
                        metadata: {
                            teamId: team._id,
                            projectId: team.project,
                            roleId: roleId,
                            rejectedInvitationId: invitation._id,
                            suggestedCandidateId: nextBestCandidate.employee,
                            score: nextBestCandidate.score,
                            roleName: role?.roleName,
                            projectName: project?.name
                        }
                    });
                }
            }
        }
    }

    // Call syncTeamStatus to handle automated transitions (e.g. to ACTIVE if all accepted)
    await syncTeamStatus(String(invitation.team));

    return res.status(200).json(
        new ApiResponse(200, updatedInvitation, `Invitation ${status.toLowerCase()} successfully`)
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

    const team = await findTeamById(teamId);
    if (!team) throw new ApiError(404, "Team not found");

    if (team.manager.toString() !== managerId.toString()) {
        throw new ApiError(403, "Not authorized");
    }

    // Check if an invitation already exists for this role in this team
    const existingActive = await findActiveInvitationForRole(teamId, roleId);

    if (existingActive) {
        throw new ApiError(400, "An invitation is already pending for this role. Cancel it before sending a new one.");
    }

    const invitation = await createInvitation({
        team: teamId,
        project: team.project, // Mandatory project reference
        employee: employeeId,
        role: roleId,
        invitedBy: managerId,
        status: "PENDING",
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000)
    });

    // Update team status if it was DRAFT
    if (team.status === "DRAFT") {
        await updateTeamStatus(teamId, "INVITATIONS_SENT");
    }

    // Create notification for employee
    const project = await findProjectById(String(team.project));
    const role = await findRoleById(roleId);
    await createNotification({
        user: employeeId,
        type: "INVITATION",
        message: `You have been invited to join team "${team.name}" as ${role?.roleName || "a member"} for project "${project?.name || "Project"}".`,
        referenceId: invitation._id,
        metadata: {
            teamId: team._id,
            projectId: team.project,
            roleId: roleId,
            invitationId: invitation._id,
            projectName: project?.name,
            teamName: team.name,
            roleName: role?.roleName
        }
    });

    // Sync team status (might move to WAITING if all roles invited)
    await syncTeamStatus(teamId as string);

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
    const user = (req as any).user;
    const userId = user?._id;
    const userRole = user?.role;

    // @desc Get invitations for a team
    const team = await findTeamById(teamId as string);

    if (!team) throw new ApiError(404, "Team not found");

    if (userRole === "Manager") {
        if (team.manager.toString() !== userId.toString()) {
            throw new ApiError(403, "Not authorized");
        }
    } else if (userRole === "Employee") {
        const isMember = team.members.some(m => m.employee.toString() === userId.toString());
        if (!isMember) {
            throw new ApiError(403, "Not authorized to view invitations for this team");
        }
    }

    const invitations = await getInvitationsByTeamRepo(teamId as string);


    return res.status(200).json(
        new ApiResponse(200, invitations, "Invitations fetched successfully")
    );
});