import { Schema, model } from "mongoose";
import { type IRoleSuggestion } from "#types/roleSuggestion.types.js";

const roleSuggestionSchema = new Schema<IRoleSuggestion>(
    {
        employee: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
        },
        project: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            required: true,
        },
        suggestedRole: {
            type: Schema.Types.ObjectId,
            ref: "Role",
            required: true,
        },
        matchScore: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
        },
        reason: {
            type: String,
            required: true,
        },
    },
    { timestamps: true }
);

export const RoleSuggestion = model<IRoleSuggestion>(
    "RoleSuggestion",
    roleSuggestionSchema
);
