import { Types, Document } from "mongoose";

export enum AvailabilityStatus {
    AVAILABLE = "AVAILABLE",
    PARTIAL = "PARTIAL",
    BUSY = "BUSY"
}

export interface ISkill {
    skillName: string;
    level: number;
    yearsExperience: number;
}

export interface IPastProject {
    project: Types.ObjectId;
    role: string;
    contributionPercentage: number;
    successRating: number;
}

export interface IEmployee extends Document {
    name: string;
    email: string;
    designation: string;
    department?: string;
    role: "Employee" | "Manager";

    skills: ISkill[];
    totalExperienceYears: number;

    pastProjects: IPastProject[];

    currentWorkloadPercentage: number;
    availabilityStatus: AvailabilityStatus;

    performanceRating: number;

    password: string;
    refreshToken?: string;
    createdAt: Date;
    updatedAt: Date;
    isActive: boolean;

    isPasswordCorrect(password: string): Promise<boolean>;
    generateAccessToken(): string;
    generateRefreshToken(): string;
}
