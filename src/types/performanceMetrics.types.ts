import { Types } from "mongoose";

export interface IPerformanceMetrics {
    employee: Types.ObjectId;
    completedProjects: number;
    averageRating: number; // 0 - 5
    efficiencyScore: number; // 0 - 100
    skillScore: number; // 0 - 100
    lastUpdated?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
