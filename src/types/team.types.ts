import { Types } from "mongoose";

export type TeamStatus =
  | "DRAFT"
  | "INVITATIONS_SENT"
  | "WAITING"
  | "CONFIRMED"
  | "FAILED";

// Team Member (Actual Selected)
export interface ITeamMember {
  employee: Types.ObjectId;
  role: Types.ObjectId;
  allocationPercentage: number;
}

// Suggestion Candidate (AI Output)
export interface ISuggestionCandidate {
  employee: Types.ObjectId;
  score: number;
  selected?: boolean;
}

// Role Suggestion
export interface IRoleSuggestion {
  role: Types.ObjectId;
  candidates: ISuggestionCandidate[];
}

// Team
export interface ITeam {
  name: string;
  project: Types.ObjectId;
  manager: Types.ObjectId;
  status: TeamStatus;

  members: ITeamMember[];

  suggestions: IRoleSuggestion[];

  createdAt?: Date;
  updatedAt?: Date;
}
