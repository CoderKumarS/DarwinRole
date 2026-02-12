import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response, NextFunction } from 'express';

// 1. Recreate __dirname for ESM (since it's not available by default)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 2. Define the path (I recommend putting this in your central 'logs' folder)
const logFilePath = path.join(__dirname, '..', '..', 'logs', 'requests.log');

const timeLog = (req: Request, res: Response, next: NextFunction): void => {
    const start = process.hrtime();

    res.on('finish', () => {
        const duration = process.hrtime(start);
        const ms = (duration[0] * 1e3 + duration[1] / 1e6).toFixed(2);
        const now = new Date();

        const logMessage =
            `Date: ${now.toLocaleDateString()} Time: ${now.toLocaleTimeString()} | ` +
            `Method: ${req.method} | Route: ${req.originalUrl} | ` +
            `Status: ${res.statusCode} | IP: ${req.ip} | Duration: ${ms}ms\n`;

        // Log to terminal (this will be captured by your global interceptor)
        console.log(logMessage.trim());

        fs.appendFile(logFilePath, logMessage, (err: NodeJS.ErrnoException | null) => {
            if (err) {
                console.error('Failed to write request log to file:', err);
            }
        });
    });

    next();
};

export default timeLog;