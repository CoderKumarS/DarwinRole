import { Router } from "express";
import {
    createDraftTeam,
    updateDraftTeam,
    deleteDraftTeam,
    getDraftTeams,
    generateRoleSuggestions,
    selectCandidate,
    updateTeamStatus,
    analyzeTeamRisk,
    addOpenRole,
    removeOpenRole,
    getTeamStats,
    getTeamById,
    addManualCandidate
} from "#controller/team.controller.js";

import { sendInvitations as sendInvitationsController } from "#controller/invitation.controller.js";

import { verifyJWT } from "#middleware/auth.middleware.js";
import { aiRateLimiter } from "#middleware/aiRateLimiter.js";

const router = Router();

// Auth Middleware
router.use(verifyJWT);

// Team Routes Manager
router.route("/")
    .post(createDraftTeam) // Create new draft team
    .get(getDraftTeams); // Get all draft teams

router.route("/stats")
    .get(getTeamStats); // Get team statistics with aggregation

router.route("/:id")
    .get(getTeamById) // Get team by ID
    .patch(updateDraftTeam) // Update draft team
    .delete(deleteDraftTeam); // Delete draft team

router.route("/:id/suggest")
    .post(aiRateLimiter, generateRoleSuggestions); // Generate role suggestions (rate limited)

router.route("/:id/select-candidate")
    .post(selectCandidate); // Select candidate

router.route("/:id/status")
    .patch(updateTeamStatus); // Update team status

router.route("/:id/ai-risk-analysis")
    .get(aiRateLimiter, analyzeTeamRisk); // Analyze team risk using AI (rate limited)

router.route("/:id/send-invitations")
    .post(sendInvitationsController); // Send invitations

router.route("/:id/open-roles")
    .post(addOpenRole); // Add role to open positions

router.route("/:id/open-roles/:roleId")
    .delete(removeOpenRole); // Remove role from open positions

router.route("/:id/manual-candidate")
    .post(addManualCandidate); // Add candidate manually and invite

import { triggerFallback } from "#controller/fallback.controller.js";
router.route("/:id/fallback")
    .post(triggerFallback); // Trigger fallback logic

export default router;