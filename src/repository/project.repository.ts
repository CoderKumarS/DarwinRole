import Project from "#model/project.model.js";
import { Types } from "mongoose";

export const getProjectListWithStats = async (userId: string, userRole: string) => {
    const matchQuery: any = {};

    if (userRole === "Manager") {
        matchQuery.manager = new Types.ObjectId(userId);
    }

    return await Project.aggregate([
        {
            $match: matchQuery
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
            $lookup: {
                from: "teams",
                localField: "_id",
                foreignField: "project",
                as: "teamDetails"
            }
        },
        {
            $unwind: {
                path: "$teamDetails",
                preserveNullAndEmptyArrays: true
            }
        },
        {
            $match: userRole === "Employee" ? {
                "teamDetails.members.employee": new Types.ObjectId(userId)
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
                _id: 1,
                name: 1,
                description: 1,
                status: 1,
                managerName: "$managerDetails.name",
                totalRolesCount: 1,
                filledRolesCount: 1,
                teamStatus: 1,
                teamName: 1,
                teamId: 1,
                createdAt: 1,
                updatedAt: 1
            }
        },
        {
            $sort: { createdAt: -1 }
        }
    ]);
};
