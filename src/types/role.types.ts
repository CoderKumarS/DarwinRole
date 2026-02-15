import { Types } from "mongoose";

export interface IRequiredSkill {
  skillName: string;
  minimumLevel: number;
}

export interface IRole {
  project: Types.ObjectId;
  roleName: string;
  description?: string;
  requiredSkills: IRequiredSkill[];
  numberOfPositions: number;
  priorityLevel: number;
  minimumLevel: number;
}
