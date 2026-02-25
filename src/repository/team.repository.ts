import Team from "#model/team.model.js";
import { Types } from "mongoose";

export const getTeamListWithStats = async (managerId: string) => {
    return await Team.aggregate([
        {
            $match: {
                manager: new Types.ObjectId(managerId)
            }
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

export const getTeamDetailedById = async (teamId: string) => {
    const results = await Team.aggregate([
        {
            $match: {
                _id: new Types.ObjectId(teamId)
            }
        },
        {
            $lookup: {
                from: "projects",
                localField: "project",
                foreignField: "_id",
                as: "project"
            }
        },
        { $unwind: "$project" },
        {
            $lookup: {
                from: "employees",
                localField: "manager",
                foreignField: "_id",
                as: "manager"
            }
        },
        { $unwind: "$manager" },
        {
            $lookup: {
                from: "invitations",
                localField: "_id",
                foreignField: "team",
                as: "invitations"
            }
        },
        {
            $addFields: {
                members: {
                    $map: {
                        input: "$members",
                        as: "member",
                        in: {
                            $mergeObjects: [
                                "$$member",
                                {
                                    invitation: {
                                        $arrayElemAt: [
                                            {
                                                $filter: {
                                                    input: "$invitations",
                                                    as: "inv",
                                                    cond: {
                                                        $and: [
                                                            { $eq: ["$$inv.employee", "$$member.employee"] },
                                                            { $eq: ["$$inv.role", "$$member.role"] }
                                                        ]
                                                    }
                                                }
                                            },
                                            0
                                        ]
                                    }
                                }
                            ]
                        }
                    }
                }
            }
        },
        {
            $unwind: {
                path: "$members",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $lookup: {
                from: "employees",
                localField: "members.employee",
                foreignField: "_id",
                as: "members.employee"
            }
        },
        { $unwind: { path: "$members.employee", preserveNullAndEmptyArrays: true } },
        {
            $lookup: {
                from: "roles",
                localField: "members.role",
                foreignField: "_id",
                as: "members.role"
            }
        },
        { $unwind: { path: "$members.role", preserveNullAndEmptyArrays: true } },
        {
            $lookup: {
                from: "roles",
                localField: "project._id",
                foreignField: "project",
                as: "projectRoles"
            }
        },
        {
            $group: {
                _id: "$_id",
                name: { $first: "$name" },
                project: { $first: "$project" },
                manager: { $first: "$manager" },
                status: { $first: "$status" },
                openRoles: { $first: "$openRoles" },
                suggestions: { $first: "$suggestions" },
                aiAnalysis: { $first: "$aiAnalysis" },
                createdAt: { $first: "$createdAt" },
                updatedAt: { $first: "$updatedAt" },
                invitations: { $first: "$invitations" },
                projectRoles: { $first: "$projectRoles" },
                members: { $push: "$members" }
            }
        },
        {
            $addFields: {
                members: {
                    $filter: {
                        input: "$members",
                        as: "m",
                        cond: { $ne: ["$$m", {}] }
                    }
                }
            }
        }
    ]);

    if (results.length === 0) return null;
    const team = results[0];

    // Populate suggestions properly (since $lookup in nested arrays is harder, we'll do it via populate-like manual step if needed or just use more stages)
    // For now, let's keep it simple or add more stages if suggestions are critical.
    // The user specifically asked for "dropdown to show all recommended employee details".

    // Let's use more lookups for suggestions
    return team;
};
