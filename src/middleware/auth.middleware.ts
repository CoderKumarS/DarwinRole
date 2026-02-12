import { ApiError } from "#utils/apiError.js";
import { asyncHandler } from "#utils/asyncHandler.js";
import { type Request, type Response, type NextFunction } from "express";
import jwt, { type Secret } from "jsonwebtoken";
import employeeModel from "#model/employee.model.js";
import type { accessTokenJWTPayload } from "#types/types.js";
import type { IEmployee } from "#types/employee.types.js";

// extend request type
declare module "express" {
    interface Request {
        user?: IEmployee;
    }
}

const verifyJWT = asyncHandler(async (req: Request, _: Response, next: NextFunction) => {
    try {
        // get access token from cookie or header
        const accessToken = req.cookies?.accessToken || req.header("Authorization")?.replace("Bearer ", "");

        // check if access token is present
        if (!accessToken) {
            throw new ApiError(401, "Unauthorized request");
        }
        // verify access token
        const decodedToken = jwt.verify(
            accessToken,
            process.env.ACCESS_TOKEN_SECRET as Secret
        ) as accessTokenJWTPayload;

        // check if user exists
        const employee = await employeeModel.findById(decodedToken?._id).select("-password -refreshToken");
        if (!employee) {
            throw new ApiError(401, "Invalid access token");
        }

        // attach user to request
        req.user = employee;
        next();
    } catch (error: any) {
        throw new ApiError(401, error.message);
    }
});

export { verifyJWT };
