import { Notification } from "#model/notification.model.js";
import { Types } from "mongoose";

export const createNotification = async (data: any) => {
    return await Notification.create(data);
};

/**
 * Fetch notifications for a user, enriched with live invitationStatus
 * for INVITATION type notifications by joining the invitations collection.
 * This ensures old invitations (accepted before the stamp fix) also show
 * the correct UI state on the frontend.
 */
export const getNotificationsByUser = async (userId: string) => {
    const objectId = new Types.ObjectId(userId);

    const results = await Notification.aggregate([
        { $match: { user: objectId } },
        { $sort: { createdAt: -1 } },
        // Join invitations collection for INVITATION type only
        {
            $lookup: {
                from: "invitations",
                let: {
                    invId: { $toObjectId: { $ifNull: ["$metadata.invitationId", "000000000000000000000000"] } },
                    nType: "$type"
                },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$$nType", "INVITATION"] },
                                    { $eq: ["$_id", "$$invId"] }
                                ]
                            }
                        }
                    },
                    { $project: { status: 1, _id: 0 } }
                ],
                as: "_invitationDoc"
            }
        },
        // Inject invitationStatus into metadata from the joined invitation
        {
            $addFields: {
                metadata: {
                    $cond: {
                        if: {
                            $and: [
                                { $eq: ["$type", "INVITATION"] },
                                { $gt: [{ $size: "$_invitationDoc" }, 0] }
                            ]
                        },
                        then: {
                            $mergeObjects: [
                                "$metadata",
                                { invitationStatus: { $arrayElemAt: ["$_invitationDoc.status", 0] } }
                            ]
                        },
                        else: "$metadata"
                    }
                }
            }
        },
        { $unset: "_invitationDoc" }
    ]);

    return results;
};

export const markNotificationAsRead = async (id: string, userId: string) => {
    return await Notification.findOneAndUpdate(
        { _id: id, user: userId },
        { isRead: true },
        { new: true }
    );
};

export const markAllNotificationsAsRead = async (userId: string) => {
    return await Notification.updateMany(
        { user: new Types.ObjectId(userId), isRead: false },
        { isRead: true }
    );
};

export const markAsRead = async (id: string) => {
    return await Notification.findByIdAndUpdate(id, { isRead: true }, { new: true });
};

/**
 * After an employee responds to an invitation, stamp the status into the
 * corresponding INVITATION notification's metadata so the frontend can
 * show the correct disabled state on next load.
 */
export const stampInvitationStatusOnNotification = async (invitationId: string, status: string) => {
    return await Notification.findOneAndUpdate(
        { 'metadata.invitationId': invitationId, type: 'INVITATION' },
        { $set: { 'metadata.invitationStatus': status, isRead: true } },
        { new: true }
    );
};
