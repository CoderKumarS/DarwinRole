import { Schema, model, Document, Types } from "mongoose";

export interface IAIUsage extends Document {
    projectId?: Types.ObjectId;
    tenantId?: Types.ObjectId;
    serviceProvider: 'gemini' | 'openai' | 'anthropic';
    feature: 'role_generation' | 'risk_analysis' | 'candidate_matching';
    tokensInput: number;
    tokensOutput: number;
    aiModel: string;
    cost: number;
    requestTimestamp: Date;
    status: 'success' | 'failed' | 'rate_limited';
}

const aiUsageSchema = new Schema<IAIUsage>(
    {
        projectId: {
            type: Schema.Types.ObjectId,
            ref: "Project",
            index: true
        },
        tenantId: {
            type: Schema.Types.ObjectId,
            index: true
        },
        serviceProvider: {
            type: String,
            enum: ['gemini', 'openai', 'anthropic'],
            required: true
        },
        feature: {
            type: String,
            enum: ['role_generation', 'risk_analysis', 'candidate_matching'],
            required: true
        },
        tokensInput: { type: Number, required: true, default: 0 },
        tokensOutput: { type: Number, required: true, default: 0 },
        aiModel: { type: String, required: true },
        cost: { type: Number, required: true, default: 0 },
        requestTimestamp: { type: Date, default: Date.now, index: true },
        status: {
            type: String,
            enum: ['success', 'failed', 'rate_limited'],
            default: 'success'
        }
    },
    { timestamps: true }
);

// Compound indexes for common queries
aiUsageSchema.index({ projectId: 1, requestTimestamp: -1 });
aiUsageSchema.index({ tenantId: 1, requestTimestamp: -1 });

export const AIUsage = model<IAIUsage>("AIUsage", aiUsageSchema);

