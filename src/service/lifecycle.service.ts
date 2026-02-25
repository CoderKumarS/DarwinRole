import Project from "#model/project.model.js";
import Team from "#model/team.model.js";
import { Invitation } from "#model/invitation.model.js";
import { ProjectStatus } from "#types/project.types.js";

/**
 * Synchronizes a project's status based on the statuses of its teams.
 */
export const syncProjectStatus = async (projectId: string) => {
    const project = await Project.findById(projectId);
    if (!project) return;

    const teams = await Team.find({ project: projectId });

    if (teams.length === 0) {
        if (project.status !== ProjectStatus.DRAFT) {
            project.status = ProjectStatus.DRAFT;
            await project.save();
        }
        return;
    }

    const allCompleted = teams.every(t => t.status === "COMPLETED");
    const anyNotCompleted = teams.some(t => t.status !== "COMPLETED");

    if (allCompleted) {
        // When all teams are completed, project moves to ACTIVE (ready to be marked as COMPLETED manually)
        if (project.status !== ProjectStatus.ACTIVE && project.status !== ProjectStatus.COMPLETED) {
            project.status = ProjectStatus.ACTIVE;
            await project.save();
        }
    } else if (anyNotCompleted) {
        // If there's at least one team and they are not all completed
        if (project.status === ProjectStatus.DRAFT || project.status === ProjectStatus.ACTIVE) {
            project.status = ProjectStatus.TEAM_FORMING;
            await project.save();
        }
    }
};

/**
 * Synchronizes a team's status based on invitations and member acceptance.
 */
export const syncTeamStatus = async (teamId: string) => {
    const team = await Team.findById(teamId);
    if (!team) return;

    // Don't auto-transition from terminal or highly specific statuses
    if (["ACTIVE", "COMPLETED", "FAILED", "FINALIZED"].includes(team.status as string)) return;

    const invitations = await Invitation.find({ team: teamId });

    if (invitations.length === 0) {
        if (team.status !== "DRAFT") {
            team.status = "DRAFT";
            await team.save();
        }
        return;
    }

    const allAccepted = invitations.every(inv => inv.status === "ACCEPTED");
    const allProcessed = invitations.every(inv => inv.status !== "PENDING"); // ACCEPTED or REJECTED
    const anyPending = invitations.some(inv => inv.status === "PENDING");
    const anySent = invitations.length > 0;

    // Requirement: "when all candidate accept invite then make it to active"
    if (allAccepted && invitations.length > 0) {
        team.status = "ACTIVE";
        await team.save();
        // Trigger project sync when team status changes
        await syncProjectStatus(String(team.project));
        return;
    }

    // Requirement: "when all role candidate get invite sent then make it to waiting"
    // Check if every selected member has an invitation
    const allMembersInvited = team.members.every(member =>
        invitations.some(inv => String(inv.employee) === String(member.employee) && String(inv.role) === String(member.role))
    );

    if (allMembersInvited && anyPending) {
        team.status = "WAITING";
    } else if (anySent) {
        // Requirement: "when invitation sent to any one candidate make to invitation sent status"
        team.status = "INVITATIONS_SENT";
    }

    if (team.isModified("status")) {
        await team.save();
        await syncProjectStatus(String(team.project));
    }
};
