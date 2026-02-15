import type { CookieOptions } from "express";

export const DATABASE = 'DBOX'; // database name for database service
export const PORT = 3000;       // port number for server
export const LIMIT = "16kb"     // limit for data transfer rate
// set refresh token in cookie
export const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
};