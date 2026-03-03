import mongoose, { Schema, type Model } from "mongoose";
import bcrypt from "bcrypt";
import jwt, { type Secret } from "jsonwebtoken";
import { type IEmployee, AvailabilityStatus } from "#types/employee.types.js";

const skillSchema = new Schema({
    skillName: {
        type: String,
        required: true
    },
    level: {
        type: Number,
        min: 1,
        max: 5,
        required: true
    },
    yearsExperience: {
        type: Number,
        default: 0
    }
}, {
    _id: false
});

const pastProjectSchema = new Schema({
    project: {
        type: Schema.Types.ObjectId,
        ref: "Project"
    },
    role: {
        type: String
    },
    contributionPercentage: {
        type: Number,
        min: 0,
        max: 100
    },
    successRating: {
        type: Number,
        min: 1,
        max: 5
    }
}, {
    _id: false
});

const employeeSchema: Schema<IEmployee> = new Schema({
    name: {
        type: String,
        required: [true, 'Name is required']
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true
    },
    designation: {
        type: String,
        required: [true, 'Designation is required']
    },
    department: {
        type: String
    },
    role: {
        type: String,
        enum: ["Employee", "Manager"],
        default: "Employee"
    },

    skills: [
        skillSchema
    ],
    totalExperienceYears: {
        type: Number,
        default: 0
    },

    pastProjects: [
        pastProjectSchema
    ],

    currentWorkloadPercentage: {
        type: Number,
        default: 0
    },

    availabilityStatus: {
        type: String,
        enum: Object.values(AvailabilityStatus),
        default: AvailabilityStatus.AVAILABLE,
        trim: true,
        uppercase: true
    },

    performanceRating: {
        type: Number,
        min: 1,
        max: 5,
        default: 3
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        select: false
    },
    refreshToken: {
        type: String,
        select: false
    },
}, {
    timestamps: true
});

employeeSchema.pre<IEmployee>("save", async function (this: IEmployee) {
    if (!this.isModified("password")) {
        return;
    }

    try {
        this.password = await bcrypt.hash(this.password, 10);
    } catch (error: any) {
        throw error;
    }
});

employeeSchema.methods.isPasswordCorrect = async function (password: string): Promise<boolean> {
    return await bcrypt.compare(password, this.password);
}

employeeSchema.methods.generateAccessToken = function (this: IEmployee): string {
    const secret = process.env.ACCESS_TOKEN_SECRET as Secret;
    const expiry = process.env.ACCESS_TOKEN_EXPIRY as string;

    if (!secret || !expiry) {
        throw new Error("JWT environment variables are missing");
    }

    return jwt.sign(
        {
            _id: this._id,
            name: this.name,
            email: this.email,
            role: this.role
        },
        secret,
        {
            expiresIn: expiry as any
        }
    );
}

employeeSchema.methods.generateRefreshToken = function (this: IEmployee): string {
    const secret = process.env.REFRESH_TOKEN_SECRET as Secret;
    const expiry = process.env.REFRESH_TOKEN_EXPIRY as string;

    if (!secret || !expiry) {
        throw new Error("JWT environment variables are missing");
    }

    return jwt.sign(
        {
            _id: this._id
        },
        secret,
        {
            expiresIn: expiry as any
        }
    );
}
const Employee: Model<IEmployee> = mongoose.model<IEmployee>("Employee", employeeSchema);

export default Employee;

