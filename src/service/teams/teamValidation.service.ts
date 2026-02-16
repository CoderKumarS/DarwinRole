import { ApiError } from "#utils/apiError.js";
import Role from "#model/role.model.js";

export const validateTeamBeforeFinalize = async (
  team: any,
  nextStatus: string
) => {
  // Only validate when moving to FINALIZED
  if (nextStatus !== "FINALIZED") return;

  //  1️ Must have members
  if (!team.members || team.members.length === 0) {
    throw new ApiError(400, "Cannot finalize team without members");
  }

  //  2️  Allocation must be valid
  for (const member of team.members) {
    if (member.allocationPercentage <= 0) {
      throw new ApiError(
        400,
        "All members must have allocation greater than 0"
      );
    }

    if (member.allocationPercentage > 100) {
      throw new ApiError(
        400,
        "Allocation percentage cannot exceed 100"
      );
    }
  }

  //  3️ Prevent duplicate employees
  const employeeIds = team.members.map((m: any) =>
    m.employee.toString()
  );

  const uniqueEmployees = new Set(employeeIds);

  if (uniqueEmployees.size !== employeeIds.length) {
    throw new ApiError(400, "Duplicate employees detected in team");
  }

  //  4️ Fetch project roles
  const projectRoles = await Role.find({
    project: team.project,
  });

  if (!projectRoles || projectRoles.length === 0) {
    throw new ApiError(
      400,
      "No roles defined for this project"
    );
  }

  const validRoleIds = new Set(
    projectRoles.map((r) => r._id.toString())
  );

  //  5️ Ensure member roles belong to project
  for (const member of team.members) {
    if (!validRoleIds.has(member.role.toString())) {
      throw new ApiError(
        400,
        "Team contains role not belonging to this project"
      );
    }
  }

  //  6️ Ensure required positions filled
  for (const role of projectRoles) {
    const assignedCount = team.members.filter(
      (m: any) =>
        m.role.toString() === role._id.toString()
    ).length;

    if (assignedCount < role.numberOfPositions) {
      throw new ApiError(
        400,
        `Role '${role.roleName}' requires ${role.numberOfPositions} position(s), but only ${assignedCount} assigned`
      );
    }
  }

    //  7️ Suggestion Consistency Validation
  if (team.suggestions && team.suggestions.length > 0) {
    const memberEmployeeIds = new Set(
      team.members.map((m: any) =>
        m.employee.toString()
      )
    );

    for (const suggestion of team.suggestions) {
      const selectedCandidates = suggestion.candidates.filter(
        (c: any) => c.selected === true
      );

      if (selectedCandidates.length !== 1) {
        throw new ApiError(
          400,
          "Each role must have exactly one selected candidate"
        );
      }

      const selectedEmployeeId =
        selectedCandidates[0].employee.toString();

      if (!memberEmployeeIds.has(selectedEmployeeId)) {
        throw new ApiError(
          400,
          "Selected candidate is not present in team members"
        );
      }
    }
  }
};
