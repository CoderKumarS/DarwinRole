import { Router } from "express";
import { getNotifications, markAsRead, markAllAsRead } from "#controller/notification.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

router.route("/")
    .get(getNotifications);

router.route("/read-all")
    .patch(markAllAsRead);

router.route("/:id/read")
    .patch(markAsRead);

export default router;
