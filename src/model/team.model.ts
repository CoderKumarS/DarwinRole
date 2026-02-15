import { Schema, model } from "mongoose";
import { type ITeam } from "#types/team.types.js";

const teamMemberSchema = new Schema(
    {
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
        allocationPercentage: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
        },
        invitationStatus: {
            type: String,
            enum: ["PENDING", "ACCEPTED", "REJECTED"],
            default: "PENDING",
        },
    },
    { _id: false }
);

const teamSchema = new Schema<ITeam>(
    {
        name: { type: String, required: true },
        project: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        manager: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        status: {
            type: String,
            enum: ["DRAFT", "INVITATIONS_SENT", "WAITING", "CONFIRMED", "FAILED"],
            default: "DRAFT",
        },
        members: [teamMemberSchema]

    },
    { timestamps: true }
);

teamSchema.index({ project: 1 }, { unique: true });

const Team = model<ITeam>("Team", teamSchema);

export default Team;
