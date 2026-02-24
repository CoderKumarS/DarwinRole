import { Router } from "express";
import { respondToInvitation, sendIndividualInvitation, getInvitationsByTeam } from "#controller/invitation.controller.js";
import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

router.route("/individual")
    .post(sendIndividualInvitation);

router.route("/team/:teamId")
    .get(getInvitationsByTeam);

router.route("/:id/respond")
    .post(respondToInvitation); // Respond to invitation (Accept/Reject)

export default router;
