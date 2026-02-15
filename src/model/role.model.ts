import { Schema, model } from "mongoose";
import { type IRole } from "#types/role.types.js";

const requiredSkillSchema = new Schema({
    skillName: {
        type: String,
        required: true
    },
    minimumLevel: {
        type: Number,
        min: 1,
        max: 5
    }
}, { _id: false });

const roleSchema = new Schema<IRole>({
    project: {
        type: Schema.Types.ObjectId,
        ref: "Project",
        required: true
    },
    roleName: {
        type: String,
        required: true
    },
    description: {
        type: String
    },
    requiredSkills: [requiredSkillSchema],
    numberOfPositions: {
        type: Number,
        default: 1
    },
    priorityLevel: {
        type: Number,
        default: 1
    }
}, { timestamps: true });

roleSchema.index({ project: 1, roleName: 1 }, { unique: true });

const Role = model<IRole>("Role", roleSchema);
export default Role;