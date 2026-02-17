import { Schema, model } from "mongoose";
import { type INotification } from "#types/notification.types.js";

const notificationSchema = new Schema<INotification>(
    {
        user: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        type: {
            type: String,
            enum: ["INVITATION", "TEAM_UPDATE", "ROLE_SUGGESTION", "PROJECT_UPDATE", "FALLBACK_SUGGESTION"],
            required: true,
        },
        message: {
            type: String,
            required: true,
        },
        referenceId: {
            type: Schema.Types.ObjectId,
        },
        metadata: {
            type: Map,
            of: Schema.Types.Mixed,
        },
        isRead: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

export const Notification = model<INotification>(
    "Notification",
    notificationSchema
);
