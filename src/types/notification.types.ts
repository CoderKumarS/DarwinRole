import { Types } from "mongoose";

export type NotificationType =
    | "INVITATION"
    | "TEAM_UPDATE"
    | "ROLE_SUGGESTION"
    | "PROJECT_UPDATE"
    | "FALLBACK_SUGGESTION";

export interface INotification {
    user: Types.ObjectId; // Employee
    type: NotificationType;
    message: string;
    referenceId?: Types.ObjectId; // Related entity
    metadata?: Record<string, any>; // Extra data like candidateId, roleId
    isRead: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
