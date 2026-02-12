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
        members: [teamMemberSchema],
    },
    { timestamps: true }
);

export const Team = model<ITeam>("Team", teamSchema);
