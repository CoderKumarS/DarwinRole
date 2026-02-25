import Project from "#model/project.model.js";
import { Types } from "mongoose";

export const getProjectListWithStats = async (managerId: string) => {
    return await Project.aggregate([
        {
            $match: {
                manager: new Types.ObjectId(managerId)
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
            $addFields: {
                totalRolesCount: { $size: { $ifNull: ["$requiredRoles", []] } },
                teamStatus: { $ifNull: ["$teamDetails.status", "NOT_FOUND"] },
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
                createdAt: 1,
                updatedAt: 1
            }
        },
        {
            $sort: { createdAt: -1 }
        }
    ]);
};
