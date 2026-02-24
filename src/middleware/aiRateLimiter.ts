import { type Request, type Response, type NextFunction } from "express";
import { ApiError } from "#utils/apiError.js";

interface RateLimitEntry {
    count: number;
    resetAt: number;
}

// In-memory store: keyed by userId (manager ID)
const rateLimitStore = new Map<string, RateLimitEntry>();

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS = 20;      // per window

export const aiRateLimiter = (req: Request, res: Response, next: NextFunction): void => {
    const userId = (req as any).user?._id?.toString();

    if (!userId) {
        throw new ApiError(401, "Unauthorized");
    }

    const now = Date.now();
    const entry = rateLimitStore.get(userId);

    if (!entry || now > entry.resetAt) {
        // Start a fresh window
        rateLimitStore.set(userId, { count: 1, resetAt: now + WINDOW_MS });
        next();
        return;
    }

    if (entry.count >= MAX_REQUESTS) {
        const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
        res.setHeader("Retry-After", retryAfterSec);
        res.status(429).json({
            statusCode: 429,
            message: `AI rate limit exceeded. Try again in ${retryAfterSec} seconds.`,
            retryAfter: retryAfterSec
        });
        return;
    }

    entry.count += 1;
    next();
};
