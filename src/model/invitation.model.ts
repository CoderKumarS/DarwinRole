import { Schema, model } from "mongoose";
import { type IInvitation } from "#types/invitation.types.js";

const invitationSchema = new Schema<IInvitation>(
    {
        team: {
            type: Schema.Types.ObjectId,
            ref: "Team",
            required: true,
        },
        project: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        employee: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        role: {
            type: Schema.Types.ObjectId,
            ref: "Role",
            required: true,
        },
        invitedBy: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        status: {
            type: String,
            enum: ["PENDING", "ACCEPTED", "REJECTED"],
            default: "PENDING",
        },
        expiresAt: {
            type: Date,
            required: true,
        },
        sentAt: {
            type: Date,
            default: Date.now,
        },
        respondedAt: {
            type: Date,
        },
    },
    { timestamps: true }
);

export const Invitation = model<IInvitation>("Invitation", invitationSchema);
