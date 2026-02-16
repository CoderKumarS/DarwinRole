import Employee from "#model/employee.model.js";
import Role from "#model/role.model.js";
import type { MatchResult } from "#types/types.js";

const matchEmployeesToRole = async (roleId: string, topN: number = 3): Promise<MatchResult[]> => {
    // Find role by ID
    const role = await Role.findById(roleId);
    if (!role) throw new Error("Role not found");

    // Find all employees
    const employees = await Employee.find({ role: "Employee" });

    const results: MatchResult[] = [];

    for (const employee of employees) {

        let totalScore = 0;

        // 1. SKILL MATCH (50%)
        let skillScore = 0;
        const requiredSkills = role.requiredSkills;

        for (const required of requiredSkills) {
            const empSkill = employee.skills.find((s) => s.skillName.toLowerCase() === required.skillName.toLowerCase());

            if (!empSkill) continue;

            if (empSkill.level >= required.minimumLevel) {
                skillScore += 1;
            } else {
                skillScore += empSkill.level / required.minimumLevel;
            }
        }

        const normalizedSkillScore = requiredSkills.length > 0 ? (skillScore / requiredSkills.length) * 50 : 0;
        totalScore += normalizedSkillScore;

        // 2. EXPERIENCE (10%)
        const experienceScore = Math.min(employee.totalExperienceYears / 10, 1) * 10;
        totalScore += experienceScore;

        // 3. PERFORMANCE (10%)
        const performanceScore = (employee.performanceRating / 5) * 10;
        totalScore += performanceScore;

        // 4. WORKLOAD AVAILABILITY (15%)
        const workloadScore = ((100 - employee.currentWorkloadPercentage) / 100) * 15;
        totalScore += workloadScore;

        // 5. AVAILABILITY STATUS (5%)
        const availabilityScore = employee.availabilityStatus === "AVAILABLE" ? 5 : 0;
        totalScore += availabilityScore;

        // 6. PAST PROJECT RELEVANCE (10%)
        let pastRelevance = 0;

        const relevantPastProjects = employee.pastProjects.filter((p) => p.role?.toLowerCase() === role.roleName.toLowerCase());

        if (relevantPastProjects.length > 0) {
            const avgSuccess = relevantPastProjects.reduce((sum, p) => sum + (p.successRating || 0), 0) / relevantPastProjects.length;
            pastRelevance = (avgSuccess / 5) * 10;
        }

        totalScore += pastRelevance;

        results.push({
            employeeId: employee._id.toString(),
            score: Number(totalScore.toFixed(2)),
        });
    }

    return results
        .sort((a, b) => b.score - a.score)
        .slice(0, topN);
};

export default matchEmployeesToRole;