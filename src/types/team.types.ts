import { Types } from "mongoose";

export interface ITeamMember {
    employee: Types.ObjectId;
    role: Types.ObjectId;
    allocationPercentage: number; // 0 - 100
}

export interface ITeam {
    name: string;
    project: Types.ObjectId;
    manager: Types.ObjectId; // Employee
    members: ITeamMember[];
    createdAt?: Date;
    updatedAt?: Date;
}
