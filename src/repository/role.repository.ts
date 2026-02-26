import Role from "#model/role.model.js";
import Team from "#model/team.model.js";
import { Types } from "mongoose";

export const findRoleById = async (id: string) => {
    return await Role.findById(id);
};

export const findRolesByProject = async (projectId: string) => {
    return await Role.find({ project: projectId });
};

export const createRole = async (data: any) => {
    return await Role.create(data);
};

export const findRoleByIdAndProject = async (roleId: string, projectId: string) => {
    return await Role.findOne({ _id: roleId, project: projectId });
};

export const findTeamForProject = async (projectId: string, status?: string) => {
    const query: any = { project: projectId };
    if (status) query.status = status;
    return await Team.findOne(query);
};

export const findMemberTeamForProject = async (projectId: string, userId: string) => {
    return await Team.findOne({ project: projectId, "members.employee": new Types.ObjectId(userId) });
};
