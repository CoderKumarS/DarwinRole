import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { AIUsage } from "#model/aiUsage.model.js";
import mongoose from "mongoose";

/**
 * @description Get aggregated AI usage stats for the authenticated user
 * @route GET /api/v1/usage/ai
 * @access Private
 */
export const getAIUsage = asyncHandler(async (req: Request, res: Response) => {
    const managerId = (req as any).user?._id;

    const { projectId, startDate, endDate } = req.query;

    // Build match stage
    const match: Record<string, any> = {
        tenantId: new mongoose.Types.ObjectId(managerId)
    };

    if (projectId && typeof projectId === "string") {
        match.projectId = new mongoose.Types.ObjectId(projectId);
    }

    if (startDate || endDate) {
        match.requestTimestamp = {};
        if (startDate) match.requestTimestamp.$gte = new Date(startDate as string);
        if (endDate) match.requestTimestamp.$lte = new Date(endDate as string);
    }

    // Aggregation: summary grouped by feature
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

    // Recent 20 records
    const recentRecords = await AIUsage.find(match)
        .sort({ requestTimestamp: -1 })
        .limit(20)
        .lean();

    // Overall totals
    const totals = summary.reduce(
        (acc, row) => {
            acc.totalRequests += row.totalRequests;
            acc.totalCost += row.totalCost;
            acc.totalInputTokens += row.totalInputTokens;
            acc.totalOutputTokens += row.totalOutputTokens;
            return acc;
        },
        { totalRequests: 0, totalCost: 0, totalInputTokens: 0, totalOutputTokens: 0 }
    );

    totals.totalCost = Math.round(totals.totalCost * 1_000_000) / 1_000_000;

    return res.status(200).json(
        new ApiResponse(200, { totals, byFeature: summary, recentRecords }, "AI usage stats fetched successfully")
    );
});
