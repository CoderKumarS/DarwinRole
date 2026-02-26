import { Invitation } from "#model/invitation.model.js";
import { Types } from "mongoose";

export const createInvitation = async (data: any) => {
    return await Invitation.create(data);
};

export const getInvitationById = async (id: string) => {
    return await Invitation.findById(id);
};

export const updateInvitationStatus = async (id: string, status: string) => {
    return await Invitation.findByIdAndUpdate(id, { status, respondedAt: new Date() }, { new: true });
};

export const getInvitationsByTeam = async (teamId: string) => {
    return await Invitation.find({ team: new Types.ObjectId(teamId) })
        .populate("employee", "name email avatar")
        .populate("role", "roleName");
};

export const findPendingInvitation = async (teamId: string, employeeId: string) => {
    return await Invitation.findOne({
        team: new Types.ObjectId(teamId),
        employee: new Types.ObjectId(employeeId),
        status: "PENDING"
    });
};

export const findActiveInvitationForRole = async (teamId: string, roleId: string) => {
    return await Invitation.findOne({
        team: new Types.ObjectId(teamId),
        role: new Types.ObjectId(roleId),
        status: "PENDING"
    });
};

export const findInvitationsByTeamAndRole = async (teamId: string, roleId: string) => {
    return await Invitation.find({
        team: new Types.ObjectId(teamId),
        role: new Types.ObjectId(roleId)
    }).select('employee');
};
