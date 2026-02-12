import { type Request, type Response, type CookieOptions } from "express";
import employeeModel from "#model/employee.model.js";
import { ApiError } from "#utils/apiError.js";
import { asyncHandler } from "#utils/asyncHandler.js";
import { ApiResponse } from "#utils/apiResponse.js";
import { type Types } from "mongoose";
import jwt, { type Secret } from "jsonwebtoken";
import type { refreshTokenJWTPayload } from "#types/types.js";

const generateTokens = async (userId: Types.ObjectId) => {
    try {
        const user = await employeeModel.findById(userId);

        if (!user) {
            throw new ApiError(404, "User not found");
        }

        const accessToken = user.generateAccessToken();
        const refreshToken = user.generateRefreshToken();

        user.refreshToken = refreshToken;
        await user.save({ validateBeforeSave: false });

        return { accessToken, refreshToken };
    } catch (error: any) {
        throw new ApiError(500, error.message);
    }
}

// set refresh token in cookie
const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
};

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
    const createdEmployee = await employeeModel.findById(employee._id).select(
        "-password -refreshToken"
    );
    if (!createdEmployee) {
        throw new ApiError(500, "User not created");
    }
    // return response
    return res
        .status(201)
        .json(
            new ApiResponse(201, createdEmployee, "Employee registered successfully")
        );
});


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
                accessToken,
                refreshToken
            }, "Employee logged in successfully")
        );
});

const logoutEmployee = asyncHandler(async (req: Request, res: Response) => {
    const employee = await employeeModel.findByIdAndUpdate(
        req.user?._id,
        {
            $set: {
                refreshToken: undefined
            }
        },
        {
            new: true
        }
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

const refreshAccessToken = asyncHandler(async (req: Request, res: Response) => {
    try {
        // get refresh token from cookie or header
        const incommingRefreshToken = req.cookies.refreshToken || req.body.refreshToken;

        // check if refresh token is present
        if (!incommingRefreshToken) {
            throw new ApiError(401, "Unauthorized request");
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
        const { accessToken, refreshToken: newRefreshToken } = await generateTokens(employee._id);

        // remove password and refresh token
        return res
            .status(200)
            .cookie("accessToken", accessToken, cookieOptions)
            .cookie("refreshToken", newRefreshToken, cookieOptions)
            .json(
                new ApiResponse(200, {
                    user: employee,
                    accessToken,
                    refreshToken: newRefreshToken
                }, "Access token refreshed successfully")
            );
    } catch (error: any) {
        throw new ApiError(401, error.message);
    }
});
export { loginEmployee, registerEmployee, logoutEmployee, refreshAccessToken };