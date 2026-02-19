import type { CookieOptions } from "express";

export const DATABASE = 'DBOX'; // database name for database service
export const PORT = 3000;       // port number for server
export const LIMIT = "16kb"     // limit for data transfer rate
// set refresh token in cookie
export const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
};