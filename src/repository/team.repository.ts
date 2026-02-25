import Team from "#model/team.model.js";
import { Types } from "mongoose";

export const getTeamListWithStats = async (userId: string, userRole: string) => {
    const matchQuery: any = {};

    if (userRole === "Manager") {
        matchQuery.manager = new Types.ObjectId(userId);
    } else if (userRole === "Employee") {
        matchQuery["members.employee"] = new Types.ObjectId(userId);
    }

    return await Team.aggregate([
        {
            $match: matchQuery
        },
        {
            $lookup: {
                from: "projects",
                localField: "project",
                foreignField: "_id",
                as: "projectDetails"
            }
        },
        {
            $unwind: {
                path: "$projectDetails",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $lookup: {
                from: "employees",
                localField: "manager",
                foreignField: "_id",
                as: "managerDetails"
            }
        },
        {
            $unwind: {
                path: "$managerDetails",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $addFields: {
                filledRolesCount: { $size: { $ifNull: ["$members", []] } },
                openedRolesCount: {
                    $reduce: {
                        input: { $ifNull: ["$openRoles", []] },
                        initialValue: 0,
                        in: { $add: ["$$value", "$$this.count"] }
                    }
                }
            }
        },
        {
            $addFields: {
                totalRolesCount: { $add: ["$filledRolesCount", "$openedRolesCount"] }
            }
        },
        {
            $project: {
                _id: 1,
                name: 1,
                status: 1,
                projectId: "$project",
                projectName: "$projectDetails.name",
                managerName: "$managerDetails.name",
                filledRolesCount: 1,
                openedRolesCount: 1,
                totalRolesCount: 1,
                createdAt: 1,
                updatedAt: 1
            }
        },
        {
            $sort: { createdAt: -1 }
        }
    ]);
};

export const getTeamDetailedById = async (id: string) => {
    // We use findById and deep populate for reliability and to avoid duplication bugs in complex aggregations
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

    // Fetch invitations separately for this team
    const invitations = await (Team.db.model('Invitation') as any).find({ team: id }).lean();

    // Attach invitations to members
    const membersWithInvites = team.members.map((member: any) => {
        const inv = invitations.find((i: any) =>
            String(i.employee) === String(member.employee?._id || member.employee) &&
            String(i.role) === String(member.role?._id || member.role)
        );
        return {
            ...member,
            invitation: inv || null
        };
    });

    // Fetch all roles for the project to ensure we have the full "projectRoles" list
    const projectRoles = await (Team.db.model('Role') as any).find({ project: (team.project as any)?._id || team.project }).lean();

    return {
        ...team,
        members: membersWithInvites,
        invitations,
        projectRoles
    };
};
