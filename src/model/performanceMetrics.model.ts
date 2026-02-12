import { Schema, model } from "mongoose";
import { type IPerformanceMetrics } from "#types/performanceMetrics.types.js";

const performanceMetricsSchema = new Schema<IPerformanceMetrics>(
    {
        employee: {
            type: Schema.Types.ObjectId,
            ref: "Employee",
            required: true,
            unique: true,
        },
        completedProjects: {
            type: Number,
            default: 0,
        },
        averageRating: {
            type: Number,
            min: 0,
            max: 5,
            default: 0,
        },
        efficiencyScore: {
            type: Number,
            min: 0,
            max: 100,
            default: 0,
        },
        skillScore: {
            type: Number,
            min: 0,
            max: 100,
            default: 0,
        },
        lastUpdated: {
            type: Date,
            default: Date.now,
        },
    },
    { timestamps: true }
);

export const PerformanceMetrics = model<IPerformanceMetrics>(
    "PerformanceMetrics",
    performanceMetricsSchema
);
