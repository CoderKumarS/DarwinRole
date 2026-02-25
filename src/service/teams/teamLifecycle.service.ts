import { ApiError } from "#utils/apiError.js";

const allowedTransitions: Record<string, string[]> = {
    DRAFT: ["INVITATIONS_SENT", "FINALIZED"],
    INVITATIONS_SENT: ["WAITING", "FINALIZED"],
    WAITING: ["CONFIRMED", "FAILED", "FINALIZED"],
    CONFIRMED: ["FINALIZED", "ACTIVE"],
    FINALIZED: ["ACTIVE"],
    FAILED: ["DRAFT"],       // allow retry from failed
    ACTIVE: ["COMPLETED"],
    COMPLETED: []
};

const validateStatusTransition = (
    currentStatus: string,
    nextStatus: string
) => {

    if (currentStatus === nextStatus) {
        throw new ApiError(400, "Team is already in this status");
    }
    if (!allowedTransitions[currentStatus]) {
        throw new ApiError(400, "Invalid current status");
    }
    const allowedNext = allowedTransitions[currentStatus];

    if (!allowedNext || !allowedNext.includes(nextStatus)) {
        throw new ApiError(
            400,
            `Invalid status transition from ${currentStatus} to ${nextStatus}`
        );
    }
};

export {
    validateStatusTransition
}