import type { Request, Response } from "express";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiResponse } from "#utils/apiResponse.js";
import {
    getAIUsageStats,
    getDailyTrend,
    getStatusBreakdown,
    getSuccessRateByFeature
} from "#repository/aiUsage.repository.js";

/**
 * @description Get aggregated AI usage stats for the authenticated user
 * @route GET /api/v1/usage/ai
 * @access Private
 */
export const getAIUsage = asyncHandler(async (req: Request, res: Response) => {
    const managerId = (req as any).user?._id;
    const { projectId, startDate, endDate } = req.query;

    const args = [
        String(managerId),
        projectId as string | undefined,
        startDate as string | undefined,
        endDate as string | undefined
    ] as const;

    const [{ summary, recentRecords }, dailyTrend, statusBreakdown, successRateByFeature] =
        await Promise.all([
            getAIUsageStats(...args),
            getDailyTrend(...args),
            getStatusBreakdown(...args),
            getSuccessRateByFeature(...args)
        ]);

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
        new ApiResponse(
            200,
            { totals, byFeature: summary, recentRecords, dailyTrend, statusBreakdown, successRateByFeature },
            "AI usage stats fetched successfully"
        )
    );
});
