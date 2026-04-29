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
        aiConfidence: {
            type: Number,
            min: 0,
            max: 100,
        },
        reasoning: {
            type: String,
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
        // true while background AI candidate analysis is running for this role
        candidatesGenerating: { type: Boolean, default: false },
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

const openRoleSchema = new Schema(
    {
        role: { type: Schema.Types.ObjectId, ref: "Role", required: true },
        count: { type: Number, default: 1, min: 1, max: 20 },
        addedAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const matchingSettingsSchema = new Schema({
    skillWeight: { type: Number, default: 50 },
    experienceWeight: { type: Number, default: 10 },
    performanceWeight: { type: Number, default: 10 },
    workloadWeight: { type: Number, default: 20 },
    availabilityWeight: { type: Number, default: 10 }
}, { _id: false });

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
            enum: ["DRAFT", "INVITATIONS_SENT", "WAITING", "CONFIRMED", "FINALIZED", "FAILED", "ACTIVE", "COMPLETED"],
            default: "DRAFT",
        },
        teamType: {
            type: String,
            enum: ["TECHNICAL", "PRESENTATION", "GENERAL"],
            default: "TECHNICAL"
        },
        matchingSettings: {
            type: matchingSettingsSchema,
            default: () => ({})
        },
        members: [teamMemberSchema],
        openRoles: { type: [openRoleSchema], default: [] },
        suggestions: [roleSuggestionSchema],
        aiAnalysis: {
            riskLevel: {
                type: String,
                enum: ["LOW", "MEDIUM", "HIGH"],
            },
            riskScore: Number,
            confidenceScore: Number,
            stabilityScore: Number,
            issues: [String],
            strengths: [String],
            recommendation: String,
            lastAnalyzedAt: Date,
        },
        // Background AI role generation status flag
        aiRolesGenerating: { type: Boolean, default: false },
    },
    { timestamps: true }
);

teamSchema.index({ project: 1 });

const Team = model<ITeam>("Team", teamSchema);

export default Team;
