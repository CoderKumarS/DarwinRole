// src/middlewares/error.middleware.ts
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response, NextFunction } from "express";
import { ApiError } from "#utils/apiError.js";

const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    // 1. Check if the error is an instance of your custom ApiError
    let statusCode = err.statusCode || 500;
    let message = err.message || "Internal Server Error";

    // 2. Log to error.log
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const logFilePath = path.join(__dirname, '..', '..', 'logs', 'error.log');

    const now = new Date();
    const logMessage = `Date: ${now.toLocaleDateString()} Time: ${now.toLocaleTimeString()} | ` +
        `Method: ${req.method} | Route: ${req.originalUrl} | ` +
        `Status: ${statusCode} | Message: ${message}\n` +
        `Stack: ${err.stack || 'No stack trace'}\n` +
        `--------------------------------------------------------------------------------\n`;

    fs.appendFile(logFilePath, logMessage, (fileErr) => {
        if (fileErr) console.error('Failed to write error log:', fileErr);
    });

    // 3. Format the response
    return res.status(statusCode).json({
        success: false,
        message,
        errors: err.errors || [],
        stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
    });
};

export { errorHandler };
