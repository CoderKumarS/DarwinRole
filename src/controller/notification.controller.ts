import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { Notification } from "#model/notification.model.js";
import { ApiResponse } from "#utils/apiResponse.js";

/**
 * @desc Get all notifications for the logged-in user
 * @route GET /api/v1/notifications
 * @access Private
 */
export const getNotifications = asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).user?._id;

    const notifications = await Notification.find({ user: userId })
        .sort({ createdAt: -1 });

    return res.status(200).json(
        new ApiResponse(200, notifications, "Notifications fetched successfully")
    );
});
