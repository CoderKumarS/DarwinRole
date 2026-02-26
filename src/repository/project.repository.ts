import Project from "#model/project.model.js";
import Team from "#model/team.model.js";
import { Types } from "mongoose";

export const getProjectListWithStats = async (userId: string, userRole: string) => {
    const matchQuery: any = {};

    if (userRole === "Manager") {
        matchQuery.manager = new Types.ObjectId(userId);
    }

    return await Project.aggregate([
        { $match: matchQuery },
        { $lookup: { from: "employees", localField: "manager", foreignField: "_id", as: "managerDetails" } },
        { $unwind: { path: "$managerDetails", preserveNullAndEmptyArrays: true } },
        {
            $lookup: {
                from: "invitations",
                let: { projId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$project", "$$projId"] },
                                    { $eq: ["$employee", new Types.ObjectId(userId)] },
                                    { $eq: ["$status", "ACCEPTED"] }
                                ]
                            }
                        }
                    }
                ],
                as: "acceptedInvitation"
            }
        },
        {
            $lookup: {
                from: "teams",
                localField: "_id",
                foreignField: "project",
                as: "teams"
            }
        },
        // We filter projects first based on whether user is a member of ANY team or has an invitation
        {
            $match: userRole === "Employee" ? {
                $or: [
                    { "teams.members.employee": new Types.ObjectId(userId) },
                    { "acceptedInvitation": { $ne: [] } }
                ]
            } : {}
        },
        // Then we unwind teams to get stats (note: if multiple teams, project might show multiple times)
        { $unwind: { path: "$teams", preserveNullAndEmptyArrays: true } },
        // Re-filter after unwind to ensure we show the relevant team info
        {
            $match: userRole === "Employee" ? {
                $or: [
                    { "teams.members.employee": new Types.ObjectId(userId) },
                    { "acceptedInvitation": { $ne: [] } }
                ]
            } : {}
        },
        {
            $addFields: {
                totalRolesCount: { $size: { $ifNull: ["$requiredRoles", []] } },
                teamStatus: { $ifNull: ["$teamDetails.status", "NOT_FOUND"] },
                teamName: { $ifNull: ["$teamDetails.name", null] },
                teamId: { $ifNull: ["$teamDetails._id", null] },
                filledRolesCount: { $size: { $ifNull: ["$teamDetails.members", []] } }
            }
        },
        {
            $project: {
                _id: 1, name: 1, description: 1, status: 1,
                managerName: "$managerDetails.name",
                totalRolesCount: 1, filledRolesCount: 1,
                teamStatus: 1, teamName: 1, teamId: 1,
                createdAt: 1, updatedAt: 1
            }
        },
        { $sort: { createdAt: -1 } }
    ]);
};

export const findProjectById = async (id: string) => {
    return await Project.findById(id);
};

export const createProject = async (data: any) => {
    return await Project.create(data);
};

export const findProjectByIdAndManager = async (id: string, managerId: string) => {
    return await Project.findOne({ _id: id, manager: new Types.ObjectId(managerId) });
};

export const findAndDeleteProject = async (id: string, managerId: string) => {
    return await Project.findOneAndDelete({ _id: id, manager: new Types.ObjectId(managerId) });
};

export const findProjectsForEmployee = async (userId: string) => {
    // 1. Teams where user is a member
    const memberTeams = await Team.find({ "members.employee": new Types.ObjectId(userId) });

    // 2. Teams where user has an ACCEPTED invitation (Ghost state recovery)
    const { Invitation } = await import("#model/invitation.model.js");
    const invitations = await Invitation.find({
        employee: new Types.ObjectId(userId),
        status: "ACCEPTED"
    });
    const acceptedTeamIds = invitations.map(inv => inv.team);

    const memberTeamIds = memberTeams.map(t => t._id);
    const allTeamIds = [...new Set([...memberTeamIds.map(id => id.toString()), ...acceptedTeamIds.map(id => id.toString())])];

    const finalTeams = await Team.find({ _id: { $in: allTeamIds } });
    const projectIds = finalTeams.map(t => t.project);

    return await Project.find({ _id: { $in: projectIds } }).sort({ createdAt: -1 });
};

export const findProjectsByManager = async (managerId: string) => {
    return await Project.find({ manager: new Types.ObjectId(managerId) }).sort({ createdAt: -1 });
};

export const findTeamForProject = async (projectId: string) => {
    return await Team.findOne({ project: projectId });
};

export const findTeamForEmployee = async (projectId: string, userId: string) => {
    return await Team.findOne({ project: projectId, "members.employee": new Types.ObjectId(userId) });
};
