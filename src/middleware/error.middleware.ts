// src/middlewares/error.middleware.ts
import type { Request, Response, NextFunction } from "express";
import { ApiError } from "#utils/apiError.js";

const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    // 1. Check if the error is an instance of your custom ApiError
    let statusCode = err.statusCode || 500;
    let message = err.message || "Internal Server Error";

    // 2. Format the response to match your ApiResponse structure
    return res.status(statusCode).json({
        success: false,
        message,
        errors: err.errors || [],
        stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
    });
};

export { errorHandler };
