import { AIUsage } from "#model/aiUsage.model.js";
import { Types } from "mongoose";

export const getAIUsageStats = async (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
) => {
    const match: Record<string, any> = {
        tenantId: new Types.ObjectId(managerId)
    };

    if (projectId) {
        match.projectId = new Types.ObjectId(projectId);
    }

    if (startDate || endDate) {
        match.requestTimestamp = {};
        if (startDate) match.requestTimestamp.$gte = new Date(startDate);
        if (endDate) match.requestTimestamp.$lte = new Date(endDate);
    }

    const summary = await AIUsage.aggregate([
        { $match: match },
        {
            $group: {
                _id: "$feature",
                totalRequests: { $sum: 1 },
                totalCost: { $sum: "$cost" },
                totalInputTokens: { $sum: "$tokensInput" },
                totalOutputTokens: { $sum: "$tokensOutput" },
                successCount: { $sum: { $cond: [{ $eq: ["$status", "success"] }, 1, 0] } },
                failedCount: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } }
            }
        },
        {
            $project: {
                feature: "$_id",
                totalRequests: 1,
                totalCost: { $round: ["$totalCost", 6] },
                totalInputTokens: 1,
                totalOutputTokens: 1,
                successCount: 1,
                failedCount: 1,
                _id: 0
            }
        },
        { $sort: { totalRequests: -1 } }
    ]);

    const recentRecords = await AIUsage.find(match)
        .sort({ requestTimestamp: -1 })
        .limit(20)
        .lean();

    return { summary, recentRecords };
};
