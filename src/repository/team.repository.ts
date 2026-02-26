import Team from "#model/team.model.js";
import { Types } from "mongoose";

const isValidObjectId = (id: string) => Boolean(id && Types.ObjectId.isValid(id));

export const getTeamListWithStats = async (userId: string, userRole: string) => {
    return await Team.aggregate([
        {
            $lookup: {
                from: "invitations",
                let: { tId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$team", "$$tId"] },
                                    { $eq: ["$employee", new Types.ObjectId(userId)] },
                                    { $eq: ["$status", "ACCEPTED"] }
                                ]
                            }
                        }
                    }
                ],
                as: "userInvitation"
            }
        },
        {
            $match: userRole === "Manager"
                ? { manager: new Types.ObjectId(userId) }
                : (userRole === "Employee"
                    ? {
                        $or: [
                            { "members.employee": new Types.ObjectId(userId) },
                            { "userInvitation": { $ne: [] } }
                        ]
                    }
                    : {})
        },
        { $lookup: { from: "projects", localField: "project", foreignField: "_id", as: "projectDetails" } },
        { $unwind: { path: "$projectDetails", preserveNullAndEmptyArrays: true } },
        { $lookup: { from: "employees", localField: "manager", foreignField: "_id", as: "managerDetails" } },
        { $unwind: { path: "$managerDetails", preserveNullAndEmptyArrays: true } },
        {
            $addFields: {
                filledRolesCount: { $size: { $ifNull: ["$members", []] } },
                openedRolesCount: { $reduce: { input: { $ifNull: ["$openRoles", []] }, initialValue: 0, in: { $add: ["$$value", "$$this.count"] } } }
            }
        },
        { $addFields: { totalRolesCount: { $add: ["$filledRolesCount", "$openedRolesCount"] } } },
        {
            $project: {
                _id: 1, name: 1, status: 1,
                projectId: "$project", projectName: "$projectDetails.name", managerName: "$managerDetails.name",
                filledRolesCount: 1, openedRolesCount: 1, totalRolesCount: 1, createdAt: 1, updatedAt: 1
            }
        },
        { $sort: { createdAt: -1 } }
    ]);
};

export const getTeamDetailedById = async (id: string) => {
    if (!isValidObjectId(id)) return null;
    const team = await Team.findById(id)
        .populate('project')
        .populate('manager')
        .populate('suggestions.role')
        .populate('suggestions.candidates.employee')
        .populate('members.employee')
        .populate('members.role')
        .populate('openRoles.role')
        .lean();
    if (!team) return null;
    const invitations = await (Team.db.model('Invitation') as any).find({ team: id }).lean();
    const membersWithInvites = team.members.map((member: any) => {
        const inv = invitations.find((i: any) =>
            String(i.employee) === String(member.employee?._id || member.employee) &&
            String(i.role) === String(member.role?._id || member.role)
        );
        return { ...member, invitation: inv || null };
    });
    const projectRoles = await (Team.db.model('Role') as any).find({ project: (team.project as any)?._id || team.project }).lean();
    return { ...team, members: membersWithInvites, invitations, projectRoles };
};

export const findTeamById = async (id: string) => {
    if (!isValidObjectId(id)) return null;
    return await Team.findById(id);
};

export const findTeamByIdPopulated = async (id: string) => {
    if (!isValidObjectId(id)) return null;
    return await Team.findById(id).populate("members.employee");
};

export const updateTeamStatus = async (id: string, status: string) => {
    if (!isValidObjectId(id)) return null;
    return await Team.findByIdAndUpdate(id, { $set: { status } }, { new: true });
};

export const createTeam = async (data: any) => {
    return await Team.create(data);
};

export const findTeamByProject = async (projectId: string) => {
    if (!isValidObjectId(projectId)) return null;
    return await Team.findOne({ project: projectId });
};

export const findTeamsForEmployee = async (userId: string) => {
    if (!isValidObjectId(userId)) return [];
    return await Team.find({ "members.employee": new Types.ObjectId(userId) });
};
