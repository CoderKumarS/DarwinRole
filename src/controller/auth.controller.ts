import type { Request, Response } from "express";
import employeeModel from "#model/employee.model.js";
import { ApiError } from "#utils/apiError.js";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiResponse } from "#utils/apiResponse.js";
import jwt, { type Secret } from "jsonwebtoken";
import type { refreshTokenJWTPayload } from "#types/types.js";
import { generateTokens } from "#utils/generateToken.js";
import { cookieOptions } from "#utils/constants.js";

/**
 * @description Register new employee
 * @route POST /api/auth/register
 * @access Public
 */
const registerEmployee = asyncHandler(async (req: Request, res: Response) => {
    // get user details from request body
    const {
        name,
        email,
        designation,
        department,
        role,
        password,
        skills,
        totalExperienceYears,
        pastProjects,
        currentWorkloadPercentage,
        availabilityStatus,
        performanceRating
    } = req.body;

    // validate user details
    const fieldToCheck = [
        name,
        email,
        password,
        designation,
        department,
        role,
        skills,
        totalExperienceYears,
        pastProjects,
        currentWorkloadPercentage,
        availabilityStatus,
        performanceRating
    ];
    const isAnyFieldEmpty = fieldToCheck.some((field) => {
        return typeof field === "string" && field.trim() === "";
    });

    if (isAnyFieldEmpty) {
        throw new ApiError(400, "Required fields cannot be empty strings");
    }

    // Strict role validation
    const validRoles = ["Employee", "Manager"];
    if (!validRoles.includes(role)) {
        throw new ApiError(400, `Invalid role. Must be one of: ${validRoles.join(", ")}`);
    }

    // check if user already exists
    const existedEmployee = await employeeModel.findOne({
        $or: [{ email }, { name }]
    });

    if (existedEmployee) {
        throw new ApiError(409, "Employee already exists");
    }

    // create employee object
    const employee = await employeeModel.create({
        name,
        email,
        password,
        designation,
        department,
        role,
        skills,
        totalExperienceYears,
        pastProjects,
        currentWorkloadPercentage,
        availabilityStatus,
        performanceRating
    });

    // remove password and refresh token
    // check user creation
    const createdEmployee = employee.toObject();
    const { password: savedPassword, refreshToken: savedRefreshToken, __v, ...user } = createdEmployee;

    if (!createdEmployee) {
        throw new ApiError(500, "User not created");
    }
    // generate access token and refresh token
    const { accessToken, refreshToken } = await generateTokens(createdEmployee._id as any);

    // return response
    return res
        .status(201)
        .cookie("accessToken", accessToken, cookieOptions)
        .cookie("refreshToken", refreshToken, cookieOptions)
        .json(
            new ApiResponse(201, {
                user,
                // accessToken,
                // refreshToken
            }, "Employee registered successfully")
        );
});

/**
 * @description Login employee
 * @route POST /api/auth/login
 * @access Public
 */
const loginEmployee = asyncHandler(async (req: Request, res: Response) => {
    // get user details from request body
    const {
        email,
        password
    } = req.body;

    // validate user details
    if (!(email && password)) {
        throw new ApiError(400, "All fields are required");
    }

    // check if user exists
    const employee = await employeeModel.findOne({ email });
    if (!employee) {
        throw new ApiError(404, "User not found");
    }

    // check password
    const isPasswordCorrect = await employee.isPasswordCorrect(password);
    if (!isPasswordCorrect) {
        throw new ApiError(401, "Invalid password");
    }

    // generate access token and refresh token
    const { accessToken, refreshToken } = await generateTokens(employee._id);

    // remove password and refresh token
    const employeeObj = employee.toObject();
    const { password: savedPassword, refreshToken: savedRefreshToken, __v, ...loggedEmployee } = employeeObj;

    // return response
    return res
        .status(200)
        .cookie("accessToken", accessToken, cookieOptions)
        .cookie("refreshToken", refreshToken, cookieOptions)
        .json(
            new ApiResponse(200, {
                user: loggedEmployee,
                // accessToken,
                // refreshToken
            }, "Employee logged in successfully")
        );
});

/**
 * @desc Logout employee
 * @route POST /api/auth/logout
 * @access Private
 */
const logoutEmployee = asyncHandler(async (req: Request, res: Response) => {
    const employee = await employeeModel.findByIdAndUpdate(
        req.user?._id,
        { $set: { refreshToken: undefined } },
        { new: true }
    );
    if (!employee) {
        throw new ApiError(404, "User not found");
    }
    // return response
    return res
        .status(200)
        .clearCookie("accessToken", cookieOptions)
        .clearCookie("refreshToken", cookieOptions)
        .json(
            new ApiResponse(200, {}, "Employee logged out successfully")
        );
});

/**
 * @desc Refresh access token
 * @route POST /api/auth/refresh-token
 * @access Private
 */
const refreshAccessToken = asyncHandler(async (req: Request, res: Response) => {
    try {
        // get refresh token from cookie or header
        const incommingRefreshToken = req.cookies.refreshToken;
        // check if refresh token is present
        if (!incommingRefreshToken) {
            throw new ApiError(401, "Unauthorized request: No refresh token in cookies");
        }

        // verify refresh token
        const decodedToken = jwt.verify(
            incommingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET as Secret
        ) as refreshTokenJWTPayload;

        // check if user exists
        const employee = await employeeModel.findById(decodedToken._id).select("-password");

        if (!employee) {
            throw new ApiError(401, "Invalid refresh token");
        }

        // check if refresh token is same as in database
        if (employee.refreshToken !== incommingRefreshToken) {
            throw new ApiError(401, "Invalid refresh token");
        }

        // generate new access token and refresh token
        const { accessToken, refreshToken: newRefreshToken } = await generateTokens(employee._id, true);

        // remove password and refresh token
        return res
            .status(200)
            .cookie("accessToken", accessToken, cookieOptions)
            .cookie("refreshToken", newRefreshToken, cookieOptions)
            .json(
                new ApiResponse(200, {
                    user: employee,
                    // accessToken,
                    // refreshToken: newRefreshToken
                }, "Access token refreshed successfully")
            );
    } catch (error: any) {
        throw new ApiError(401, error.message);
    }
});

/**
 * @desc    Update employee profile
 * @route   PATCH /api/auth/profile
 * @access  Private
 */
const updateProfile = asyncHandler(async (req: Request, res: Response) => {
    const employeeId = (req as any).user._id;
    const updates = req.body;

    // Fields that are allowed to be updated directly
    // name, designation, department, skills, totalExperienceYears, pastProjects, availabilityStatus, currentWorkloadPercentage, performanceRating (maybe not performanceRating?)
    // User said: "add data as per employee schema but cannot edit email"
    // So I will blacklist restricted fields instead of whitelisting, to catch more.

    const restrictedFields = [
        "email",
        "password",
        "role",
        "refreshToken",
        "_id",
        "createdAt",
        "updatedAt",
        "__v"
    ];

    restrictedFields.forEach((field) => delete updates[field]);

    const employee = await employeeModel.findByIdAndUpdate(
        employeeId,
        { $set: updates },
        { new: true, runValidators: true }
    ).select("-password -refreshToken");

    if (!employee) {
        throw new ApiError(404, "Employee not found");
    }

    return res.status(200).json(
        new ApiResponse(200, employee, "Profile updated successfully")
    );
});

export { loginEmployee, registerEmployee, logoutEmployee, refreshAccessToken, updateProfile };