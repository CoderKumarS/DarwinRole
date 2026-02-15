import { Schema, model } from "mongoose";
import { type IProject, ProjectStatus, ComplexityLevel } from "#types/project.types.js";

const projectSchema = new Schema<IProject>({
    name: { type: String, required: true },
    keywords: [{ type: String }],
    description: { type: String },
    durationWeeks: { type: Number },
    budget: { type: Number },

    complexityLevel: {
        type: String,
        enum: Object.values(ComplexityLevel),
        default: ComplexityLevel.MEDIUM
    },

    requiredRoles: [{ type: Schema.Types.ObjectId, ref: "Role" }],

    manager: {
        type: Schema.Types.ObjectId,
        ref: "Employee",
        required: true
    },

    status: {
        type: String,
        enum: Object.values(ProjectStatus),
        default: ProjectStatus.DRAFT
    }

}, { timestamps: true });

const Project = model<IProject>("Project", projectSchema);
export default Project;