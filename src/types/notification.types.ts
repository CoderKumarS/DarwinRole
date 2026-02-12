import { Types } from "mongoose";

export type NotificationType =
    | "INVITATION"
    | "TEAM_UPDATE"
    | "ROLE_SUGGESTION"
    | "PROJECT_UPDATE";

export interface INotification {
    user: Types.ObjectId; // Employee
    type: NotificationType;
    message: string;
    referenceId?: Types.ObjectId; // Related entity
    isRead: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
