import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { getNotificationsByUser, markNotificationAsRead, markAllNotificationsAsRead } from "#repository/notification.repository.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";

/**
 * @desc Get all notifications for the logged-in user
 * @route GET /api/v1/notifications
 * @access Private
 */
export const getNotifications = asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).user?._id;
    const notifications = await getNotificationsByUser(String(userId));
    return res.status(200).json(
        new ApiResponse(200, notifications, "Notifications fetched successfully")
    );
});

/**
 * @desc Mark a notification as read
 * @route PATCH /api/v1/notifications/:id/read
 * @access Private
 */
export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const userId = (req as any).user?._id;
    const notification = await markNotificationAsRead(id as string, String(userId));

    if (!notification) {
        throw new ApiError(404, "Notification not found");
    }
    return res.status(200).json(
        new ApiResponse(200, notification, "Notification marked as read")
    );
});

/**
 * @desc Mark all notifications as read for the logged-in user
 * @route PATCH /api/v1/notifications/read-all
 * @access Private
 */
export const markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).user?._id;
    await markAllNotificationsAsRead(String(userId));
    return res.status(200).json(
        new ApiResponse(200, {}, "All notifications marked as read")
    );
});
