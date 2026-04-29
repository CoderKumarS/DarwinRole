import { AIUsage } from "#model/aiUsage.model.js";
import { Types } from "mongoose";

const buildMatch = (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
): Record<string, any> => {
    const match: Record<string, any> = {
        tenantId: new Types.ObjectId(managerId)
    };
    if (projectId) match.projectId = new Types.ObjectId(projectId);
    if (startDate || endDate) {
        match.requestTimestamp = {};
        if (startDate) match.requestTimestamp.$gte = new Date(startDate);
        if (endDate) match.requestTimestamp.$lte = new Date(endDate);
    }
    return match;
};

export const getAIUsageStats = async (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
) => {
    const match = buildMatch(managerId, projectId, startDate, endDate);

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

/** Daily request count grouped by feature for trend chart */
export const getDailyTrend = async (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
) => {
    const match = buildMatch(managerId, projectId, startDate, endDate);

    return AIUsage.aggregate([
        { $match: match },
        {
            $group: {
                _id: {
                    date: { $dateToString: { format: "%Y-%m-%d", date: "$requestTimestamp" } },
                    feature: "$feature"
                },
                count: { $sum: 1 }
            }
        },
        {
            $project: {
                _id: 0,
                date: "$_id.date",
                feature: "$_id.feature",
                count: 1
            }
        },
        { $sort: { date: 1 } }
    ]);
};

/** Total counts per status (success / failed / rate_limited) */
export const getStatusBreakdown = async (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
) => {
    const match = buildMatch(managerId, projectId, startDate, endDate);

    return AIUsage.aggregate([
        { $match: match },
        {
            $group: {
                _id: "$status",
                count: { $sum: 1 }
            }
        },
        {
            $project: {
                _id: 0,
                status: "$_id",
                count: 1
            }
        },
        { $sort: { count: -1 } }
    ]);
};

/** Success rate % and token totals per feature */
export const getSuccessRateByFeature = async (
    managerId: string,
    projectId?: string,
    startDate?: string,
    endDate?: string
) => {
    const match = buildMatch(managerId, projectId, startDate, endDate);

    return AIUsage.aggregate([
        { $match: match },
        {
            $group: {
                _id: "$feature",
                total: { $sum: 1 },
                success: { $sum: { $cond: [{ $eq: ["$status", "success"] }, 1, 0] } },
                totalInputTokens: { $sum: "$tokensInput" },
                totalOutputTokens: { $sum: "$tokensOutput" }
            }
        },
        {
            $project: {
                _id: 0,
                feature: "$_id",
                total: 1,
                success: 1,
                successRate: {
                    $round: [
                        { $multiply: [{ $divide: ["$success", { $max: ["$total", 1] }] }, 100] },
                        1
                    ]
                },
                totalInputTokens: 1,
                totalOutputTokens: 1
            }
        },
        { $sort: { feature: 1 } }
    ]);
};
