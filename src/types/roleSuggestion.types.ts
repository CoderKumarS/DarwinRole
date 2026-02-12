import { Types } from "mongoose";

export interface IRoleSuggestion {
    employee: Types.ObjectId;
    project: Types.ObjectId;
    suggestedRole: Types.ObjectId;
    matchScore: number; // 0 - 100
    reason: string;
    createdAt?: Date;
    updatedAt?: Date;
}
