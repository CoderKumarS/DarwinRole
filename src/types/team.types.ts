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
  aiConfidence?: number;
  reasoning?: string;
  selected?: boolean;
}

// Role Suggestion
export interface IRoleSuggestion {
  role: Types.ObjectId;
  candidates: ISuggestionCandidate[];
}

export interface IAITeamAnalysis {
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  issues: string[];
  strengths: string[];
  recommendation: string;
  lastAnalyzedAt: Date;
}

// Team
export interface ITeam {
  name: string;
  project: Types.ObjectId;
  manager: Types.ObjectId;
  status: TeamStatus;

  members: ITeamMember[];

  suggestions: IRoleSuggestion[];

  aiAnalysis?: IAITeamAnalysis;

  createdAt?: Date;
  updatedAt?: Date;
}
