import { Router } from "express";
import {
    loginEmployee,
    registerEmployee,
    logoutEmployee,
    refreshAccessToken
} from "#controller/auth.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// public routes
// register
router.route("/register").post(registerEmployee);
// login
router.route("/login").post(loginEmployee);

// secured routes
// logout
router.route("/logout").post(verifyJWT, logoutEmployee);
// refresh token
router.route("/refresh-token").post(refreshAccessToken);

export default router;