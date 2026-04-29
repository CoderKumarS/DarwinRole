import { Types } from "mongoose";

export type TeamStatus =
  | "DRAFT"
  | "INVITATIONS_SENT"
  | "WAITING"
  | "CONFIRMED"
  | "FINALIZED"
  | "FAILED"
  | "ACTIVE"
  | "COMPLETED";

// Team Member (Actual Selected)
export interface ITeamMember {
  employee: Types.ObjectId;
  role: Types.ObjectId;
  allocationPercentage: number;
}

// Open Role (Earmarked, no employee yet)
export interface IOpenRole {
  role: Types.ObjectId;
  count: number;
  addedAt: Date;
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
  candidatesGenerating?: boolean;
}

export interface IAITeamAnalysis {
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  riskScore: number;
  confidenceScore: number;
  stabilityScore: number;
  issues: string[];
  strengths: string[];
  recommendation: string;
  lastAnalyzedAt: Date;
}

export interface IMatchingSettings {
  skillWeight: number;
  experienceWeight: number;
  performanceWeight: number;
  workloadWeight: number;
  availabilityWeight: number;
}

// Team
export interface ITeam {
  name: string;
  project: Types.ObjectId;
  manager: Types.ObjectId;
  status: TeamStatus;
  teamType: "TECHNICAL" | "PRESENTATION" | "GENERAL";
  matchingSettings: IMatchingSettings;

  members: ITeamMember[];

  openRoles: IOpenRole[];

  suggestions: IRoleSuggestion[];

  aiAnalysis?: IAITeamAnalysis;

  // Signals that background AI role recommendation is in progress
  aiRolesGenerating?: boolean;

  createdAt?: Date;
  updatedAt?: Date;
}
