import { Types } from "mongoose";

export type InvitationStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export interface IInvitation {
    project: Types.ObjectId;
    employee: Types.ObjectId;
    role: Types.ObjectId;
    invitedBy: Types.ObjectId;
    status: InvitationStatus;
    expiresAt: Date;
    createdAt?: Date;
    updatedAt?: Date;
}
