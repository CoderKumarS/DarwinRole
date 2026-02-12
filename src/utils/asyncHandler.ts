import type { Request, Response, NextFunction } from "express";
import type { RequestHandler } from "src/types/types.js";

/**
 * Wraps an async function to catch errors and pass them to the Express error handler.
 */
const asyncHandler = (requestHandler: RequestHandler) => {
    return (req: Request, res: Response, next: NextFunction): void => {
        Promise.resolve(requestHandler(req, res, next))
            .catch((err) => next(err));
    };
};

export { asyncHandler };
