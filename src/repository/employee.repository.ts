import Employee from "#model/employee.model.js";
import { Types } from "mongoose";

export const findEmployeeByEmail = async (email: string) => {
    return await Employee.findOne({ email });
};

export const findEmployeeById = async (id: string) => {
    return await Employee.findById(id);
};

export const createEmployee = async (data: any) => {
    return await Employee.create(data);
};

export const updateEmployeeById = async (id: string, updateData: any) => {
    return await Employee.findByIdAndUpdate(
        id,
        { $set: updateData },
        { new: true, runValidators: true }
    ).select("-password -refreshToken");
};

export const findEmployeeByEmailOrName = async (email: string, name: string) => {
    return await Employee.findOne({
        $or: [{ email }, { name }]
    });
};

export const findEmployeeByIdAndExcludeSensitives = async (id: string) => {
    return await Employee.findById(id).select("-password");
};

export const clearRefreshToken = async (id: string) => {
    return await Employee.findByIdAndUpdate(
        id,
        { $set: { refreshToken: undefined } },
        { new: true }
    );
};

export const searchEmployees = async (query: string, limit: number = 10) => {
    const regex = new RegExp(query, 'i');
    return await Employee.find({
        $or: [
            { name: regex },
            { email: regex },
            { designation: regex },
        ]
    })
        .select('name email designation role skills availabilityStatus currentWorkloadPercentage performanceRating totalExperienceYears')
        .limit(limit)
        .lean();
};
