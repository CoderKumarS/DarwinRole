import { Types } from "mongoose";

export enum ProjectStatus {
    DRAFT = "DRAFT",
    TEAM_FORMING = "TEAM_FORMING",
    ACTIVE = "ACTIVE",
    COMPLETED = "COMPLETED"
}

export enum ComplexityLevel {
    LOW = "LOW",
    MEDIUM = "MEDIUM",
    HIGH = "HIGH"
}

export interface IProject {
    name: string;
    keywords: string[];
    description?: string;
    durationWeeks?: number;
    budget?: number;

    complexityLevel: ComplexityLevel;

    requiredRoles: Types.ObjectId[];
    manager: Types.ObjectId;

    status: ProjectStatus;
}
