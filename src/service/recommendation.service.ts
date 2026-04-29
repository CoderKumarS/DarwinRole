import Project from "#model/project.model.js";
import Role from "#model/role.model.js";
import Team from "#model/team.model.js";
import Employee from "#model/employee.model.js";
import { aiService } from "#service/ai/ai.service.js";
import { aiUsageService } from "#service/ai/usage.service.js";
import matchEmployeesToRole from "#utils/matchingEngine.js";
import { Types } from "mongoose";

/** Pause execution for `ms` milliseconds */
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Wrap an AI call with simple exponential backoff retry.
 * On 429, wait the suggested delay then retry once.
 */
async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
    let lastError: any;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (err: any) {
            lastError = err;
            const is429 = err?.status === 429 || err?.statusCode === 429 || String(err?.message).includes('429');
            if (!is429 || attempt >= maxRetries) throw err;

            // Extract retryDelay from error details if available
            let waitMs = 15000; // default: 15s
            const retryInfo = err?.errorDetails?.find(
                (d: any) => d['@type'] === 'type.googleapis.com/google.rpc.RetryInfo'
            );
            if (retryInfo?.retryDelay) {
                // retryDelay is like "8s" or "8.5s"
                const parsed = parseFloat(String(retryInfo.retryDelay).replace('s', ''));
                if (!isNaN(parsed)) waitMs = Math.ceil(parsed * 1000) + 2000; // +2s buffer
            }

            console.log(`[RecommendationService] Rate limited (429). Retrying in ${waitMs / 1000}s... (attempt ${attempt + 1}/${maxRetries})`);
            await sleep(waitMs);
        }
    }
    throw lastError;
}

export class RecommendationService {

    /**
     * Trigger role recommendations and subsequently employee suggestions for a team.
     * Called whenever a team is created.
     */
    static async runRoleRecommendation(teamId: string, managerId: string) {
        try {
            const team = await Team.findById(teamId);
            if (!team) return;

            const project = await Project.findById(team.project);
            if (!project) return;

            console.log(`[RecommendationService] Starting role recommendation for team "${team.name}"`);

            const allExistingRoles = await Role.find({}).lean();

            // 🔵 AI CALL 1: Generate / recommend roles for this team
            const aiResponse = await withRetry(() =>
                aiService.generateRoles(project, allExistingRoles, team.name, team.teamType)
            );

            if (!aiResponse || (!aiResponse.recommendedExistingRoleIds && !aiResponse.newRoles)) {
                console.error("[RecommendationService] Invalid AI response for role recommendation");
                return;
            }

            // Process recommended roles – clone from other projects if needed
            const rawRecommendedRoles = allExistingRoles.filter(r =>
                aiResponse.recommendedExistingRoleIds?.includes(String(r._id))
            );

            const projectExistingRoles = await Role.find({ project: project._id }).lean();
            const projectExistingNames = new Map(projectExistingRoles.map(r => [r.roleName.toLowerCase().trim(), r]));

            const verifiedRecommendedRoles: any[] = [];
            const rolesToClone: any[] = [];

            for (const r of rawRecommendedRoles) {
                if (String(r.project) === String(project._id)) {
                    verifiedRecommendedRoles.push(r);
                } else {
                    const existing = projectExistingNames.get(r.roleName.toLowerCase().trim());
                    if (existing) {
                        verifiedRecommendedRoles.push(existing);
                    } else {
                        rolesToClone.push({
                            project: project._id,
                            roleName: r.roleName,
                            description: r.description ?? '',
                            requiredSkills: r.requiredSkills,
                            numberOfPositions: r.numberOfPositions,
                            priorityLevel: r.priorityLevel
                        });
                    }
                }
            }

            const clonedRoles = rolesToClone.length > 0 ? await Role.insertMany(rolesToClone) : [];
            const allProjectRoles = [...verifiedRecommendedRoles, ...clonedRoles];

            // Process new roles from AI
            const newRolesToCreate = (aiResponse.newRoles || []).slice(0, 10).map((role: any) => ({
                project: project._id,
                roleName: role.roleName,
                description: role.description || '',
                requiredSkills: Array.isArray(role.requiredSkills)
                    ? role.requiredSkills.map((skill: any) => ({
                        skillName: skill.skillName,
                        minimumLevel: Math.min(Math.max(skill.minimumLevel || 1, 1), 5),
                    }))
                    : [],
                numberOfPositions: role.numberOfPositions || 1,
                priorityLevel: role.priorityLevel || 1,
            }));

            const currentProjectNames = new Set([
                ...projectExistingNames.keys(),
                ...clonedRoles.map((r: any) => r.roleName.toLowerCase().trim())
            ]);

            const finalizedNewRoles = newRolesToCreate.filter((r: any) =>
                !currentProjectNames.has(r.roleName.toLowerCase().trim())
            );

            const createdRoles = finalizedNewRoles.length > 0
                ? await Role.insertMany(finalizedNewRoles)
                : [];

            const fullRoleList = [...createdRoles, ...allProjectRoles];

            // Only update suggestions (recommended roles with empty candidates).
            // DO NOT touch openRoles — manager adds roles manually via "Add" button.
            team.suggestions = fullRoleList.map(r => ({
                role: r._id as any,
                candidates: []
            }));

            // Mark AI generation as complete
            (team as any).aiRolesGenerating = false;

            await team.save();

            aiUsageService.trackUsage({
                projectId: String(project._id),
                tenantId: String(managerId),
                serviceProvider: 'gemini',
                feature: 'role_generation',
                tokensInput: 0, tokensOutput: 0,
                model: 'gemini-flash-latest',
                status: 'success'
            });

            // ✅ STOP HERE — candidate suggestions are triggered ONLY when manager
            // clicks "Add" on a role (addOpenRole endpoint)
            console.log(`[RecommendationService] ✅ Role recommendation complete for team "${team.name}". ${fullRoleList.length} role(s) ready.`);

        } catch (error: any) {
            // Clear the loading flag even on failure so UI doesn't stay stuck
            try {
                const Team = (await import("#model/team.model.js")).default;
                await Team.findByIdAndUpdate(teamId, { aiRolesGenerating: false });
            } catch { /* ignore */ }

            if (error?.status === 429 || String(error?.message).includes('429')) {
                console.warn("[RecommendationService] Rate limit hit during role recommendation. Suggestions will be available after manual refresh.");
            } else {
                console.error("[RecommendationService] Error in runRoleRecommendation:", error?.message || error);
            }
        }
    }

    /**
     * Trigger employee suggestions for a specific role in a team.
     * Called whenever a role is added to a team.
     */
    static async runEmployeeSuggestion(teamId: string, roleId: string, managerId: string) {
        try {
            const team = await Team.findById(teamId);
            if (!team) return;

            const project = await Project.findById(team.project);
            if (!project) return;

            const role = await Role.findById(roleId);
            if (!role) return;

            console.log(`[RecommendationService] Finding candidates for role "${role.roleName}"...`);

            const matches = await matchEmployeesToRole(roleId, role.numberOfPositions * 3, team.matchingSettings);

            const roleCandidates: any[] = [];

            // Process candidates SEQUENTIALLY to avoid rate limit bursts
            for (const match of matches) {
                const employee = await Employee.findById(match.employeeId);
                if (!employee) continue;

                const aiAnalysis = await withRetry(() => aiService.analyzeCandidate({
                    projectName: project.name,
                    roleName: role.roleName,
                    requiredSkills: role.requiredSkills,
                    skills: employee.skills,
                    currentWorkloadPercentage: employee.currentWorkloadPercentage,
                    performanceRating: employee.performanceRating,
                    pastSuccessRating: 0
                }));

                const deterministicScore = Math.min(Math.max(match.score, 0), 100);
                const aiScore = aiAnalysis.confidenceScore;
                const finalScore = (deterministicScore * 0.7) + (aiScore * 0.3);

                roleCandidates.push({
                    employee: employee._id,
                    score: Math.round(finalScore * 100) / 100,
                    aiConfidence: aiScore,
                    reasoning: aiAnalysis.reasoning,
                    selected: false
                });

                // Small delay between each candidate AI call to stay under rate limit
                await sleep(2000);
            }

            // Update team suggestions — clear the generating flag and save real candidates
            const roleIdStr = String(roleId);
            const freshTeam = await Team.findById(teamId);
            if (!freshTeam) return;

            const otherSuggestions = freshTeam.suggestions.filter(s => s.role.toString() !== roleIdStr);
            freshTeam.suggestions = [
                ...otherSuggestions,
                {
                    role: new Types.ObjectId(roleId) as any,
                    candidates: roleCandidates,
                    candidatesGenerating: false   // ✅ Clear the loading flag
                }
            ] as any;

            await freshTeam.save();

            aiUsageService.trackUsage({
                projectId: String(team.project),
                tenantId: String(managerId),
                serviceProvider: 'gemini',
                feature: 'candidate_matching',
                tokensInput: 0, tokensOutput: 0,
                model: 'gemini-flash-latest',
                status: 'success'
            });

            console.log(`[RecommendationService] Candidate suggestions saved for role "${role.roleName}" (${roleCandidates.length} candidates)`);

        } catch (error: any) {
            if (error?.status === 429 || String(error?.message).includes('429')) {
                console.warn(`[RecommendationService] Rate limit hit for role ${roleId}. Skipping. Manager can manually refresh.`);
            } else {
                console.error("[RecommendationService] Error in runEmployeeSuggestion:", error?.message || error);
            }
        }
    }
}
