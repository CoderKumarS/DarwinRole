import type { Request, Response, NextFunction } from "express";
import type { JwtPayload } from "jsonwebtoken";

// 1. API Response
export interface IApiResponse<T = any> {
    statusCode: number;
    data: T;
    message: string;
    success: boolean;
}

// 2. API Errors
export interface IApiError {
    statusCode: number;
    data: any | null;
    message: string;
    success: boolean;
    errors: any[];
    stack?: string;
}

// 3. Request handler
export type RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction
) => Promise<any> | any;

// 4. ImageKit Response
export interface IImageKitResponse {
    fileId: string;
    name: string;
    url: string;
    thumbnailUrl: string;
    // add any other fields you use
}

// 5. Access Token JWT Payload
export interface accessTokenJWTPayload extends JwtPayload {
    _id: string;
    name: string;
    email: string;
    role: string;
}

// 6. Refresh Token JWT Payload
export interface refreshTokenJWTPayload extends JwtPayload {
    _id: string;
}

// 7. Match Result
export type MatchResult = {
    employeeId: string;
    score: number;
};