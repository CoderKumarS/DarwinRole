import Employee from "#model/employee.model.js";
import Role from "#model/role.model.js";
import type { MatchResult } from "#types/types.js";

const matchEmployeesToRole = async (
    roleId: string,
    topN: number = 3,
    weights = {
        skillWeight: 50,
        experienceWeight: 10,
        performanceWeight: 10,
        workloadWeight: 20,
        availabilityWeight: 10
    }
): Promise<MatchResult[]> => {
    // Find role by ID
    const role = await Role.findById(roleId);
    if (!role) throw new Error("Role not found");

    // Find all employees
    const employees = await Employee.find({ role: "Employee" });

    const results: MatchResult[] = [];

    // Ensure weights sum up to something meaningful or just use them as absolute values
    // In this implementation, we treat them as percentages that sum to 100

    for (const employee of employees) {

        let totalScore = 0;

        // 1. SKILL MATCH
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

        const normalizedSkillScore = requiredSkills.length > 0 ? (skillScore / requiredSkills.length) * weights.skillWeight : 0;
        totalScore += normalizedSkillScore;

        // 2. EXPERIENCE
        const experienceScore = Math.min(employee.totalExperienceYears / 10, 1) * weights.experienceWeight;
        totalScore += experienceScore;

        // 3. PERFORMANCE
        const performanceScore = (employee.performanceRating / 5) * weights.performanceWeight;
        totalScore += performanceScore;

        // 4. WORKLOAD AVAILABILITY
        const workloadScore = ((100 - employee.currentWorkloadPercentage) / 100) * weights.workloadWeight;
        totalScore += workloadScore;

        // 5. AVAILABILITY STATUS
        const availabilityScore = employee.availabilityStatus === "AVAILABLE" ? weights.availabilityWeight : 0;
        totalScore += availabilityScore;

        // 6. PAST PROJECT RELEVANCE (Fixed at 10% for now or can be part of skill/experience)
        // Let's keep it as is but maybe reduce it from experience or just add it on top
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