import { Router } from "express";
import {
    createDraftTeam,
    updateDraftTeam,
    deleteDraftTeam,
    getDraftTeams,
    generateRoleSuggestions,
    selectCandidate,
    updateTeamStatus
} from "#controller/team.controller.js";

import { verifyJWT } from "#middleware/auth.middleware.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

// Team Routes Manager
router.route("/")
    .post(createDraftTeam) // Create new draft team
    .get(getDraftTeams); // Get all draft teams

router.route("/:id")
    .patch(updateDraftTeam) // Update draft team
    .delete(deleteDraftTeam); // Delete draft team

router.route("/:id/suggest")
    .post(generateRoleSuggestions); // Generate role suggestions

router.route("/:id/select-candidate")
    .post(selectCandidate); // Select candidate

router.route("/:id/status")
    .patch(updateTeamStatus); // Update team status
export default router;