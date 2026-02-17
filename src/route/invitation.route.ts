import { Router } from "express";
import { respondToInvitation } from "#controller/invitation.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

router.route("/:id/respond")
    .post(respondToInvitation); // Respond to invitation (Accept/Reject)

export default router;
