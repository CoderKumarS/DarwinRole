import { asyncHandler } from "#utils/asyncHandler.js";
import type { Request, Response } from "express";
import { Notification } from "#model/notification.model.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { ApiError } from "#utils/apiError.js";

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

/**
 * @desc Mark a notification as read
 * @route PATCH /api/v1/notifications/:id/read
 * @access Private
 */
export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const userId = (req as any).user?._id;

    const notification = await Notification.findOneAndUpdate(
        { _id: id, user: userId },
        { isRead: true },
        { new: true }
    );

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

    await Notification.updateMany(
        { user: userId, isRead: false },
        { isRead: true }
    );

    return res.status(200).json(
        new ApiResponse(200, {}, "All notifications marked as read")
    );
});
