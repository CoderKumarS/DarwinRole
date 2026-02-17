import { Types } from "mongoose";

export type InvitationStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export interface IInvitation {
    team: Types.ObjectId;
    employee: Types.ObjectId;
    role: Types.ObjectId;
    invitedBy: Types.ObjectId;
    status: InvitationStatus;
    expiresAt: Date;
    sentAt: Date;
    respondedAt?: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
