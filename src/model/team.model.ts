import { Schema, model } from "mongoose";
import { type ITeam } from "#types/team.types.js";

const suggestedCandidateSchema = new Schema(
    {
        employee: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        score: {
            type: Number,
            required: true,
        },
        selected: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false }
);

const roleSuggestionSchema = new Schema(
    {
        role: {
            type: Schema.Types.ObjectId,
            ref: "Role",
            required: true,
        },
        candidates: [suggestedCandidateSchema],
    },
    { _id: false }
);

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
        status: {
            type: String,
            enum: ["DRAFT", "FINALIZED", "ACTIVE", "COMPLETED"],
            default: "DRAFT",
        },
        members: [teamMemberSchema],
        suggestions: [roleSuggestionSchema],
    },
    { timestamps: true }
);

teamSchema.index({ project: 1 }, { unique: true });

const Team = model<ITeam>("Team", teamSchema);

export default Team;
