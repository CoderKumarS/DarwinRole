import { Router } from "express";
import { getNotifications } from "#controller/notification.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

router.route("/")
    .get(getNotifications); // Get all notifications

export default router;
