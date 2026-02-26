import { findEmployeeById } from "#repository/employee.repository.js";
import type { refreshTokenJWTPayload } from "#types/types.js";
import type { Types } from "mongoose";
import { ApiError } from "./apiError.js";
import jwt from "jsonwebtoken";

const generateTokens = async (userId: Types.ObjectId, checkToken: boolean = false) => {
    try {
        // find user by id
        const user = await findEmployeeById(String(userId));


        if (!user) throw new ApiError(404, "User not found");

        // generate access token
        const accessToken = user.generateAccessToken();
        let refreshToken = user.refreshToken || "";

        // Scenario A: Standard Login (No check needed, just generate new)
        if (!checkToken || !refreshToken) {
            refreshToken = user.generateRefreshToken();
            user.refreshToken = refreshToken;
            await user.save({ validateBeforeSave: false });
        }
        // Scenario B: Refreshing (Check if existing token is still good)
        else {
            try {
                const decoded = jwt.verify(
                    refreshToken,
                    process.env.REFRESH_TOKEN_SECRET as string,
                    { clockTolerance: 30 } // 30 seconds tolerance
                ) as refreshTokenJWTPayload;

                // Get time left in seconds
                const timeLeft = (decoded.exp || 0) - Math.floor(Date.now() / 1000);

                // If less than 5 mins left, rotate it
                if (timeLeft <= 300) {
                    refreshToken = user.generateRefreshToken();
                    user.refreshToken = refreshToken;
                    await user.save({ validateBeforeSave: false });
                }
                // Else: Use the existing refreshToken (already assigned above)
            } catch (error: any) {
                // If token is malformed or expired, generate a fresh one
                refreshToken = user.generateRefreshToken();
                user.refreshToken = refreshToken;
                await user.save({ validateBeforeSave: false });
            }
        }

        return { accessToken, refreshToken };
    } catch (error: any) {
        throw new ApiError(500, error.message || "Internal Server Error during token generation");
    }
}

export { generateTokens };