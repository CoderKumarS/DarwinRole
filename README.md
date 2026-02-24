# Backend System Documentation

This repository contains the backend for an AI-Powered Workforce Planning & Recruitment System.

## Key Features

1.  **AI-Driven Planning**: Automatically generate technical roles based on project descriptions using Generative AI.
2.  **Intelligent Candidate Selection**: AI analysis of candidate fit with confidence scores and reasoning.
3.  **Invitation Workflow**: Full lifecycle management of team invitations (Send -> Respond -> Confirm/Fail).
4.  **Auto Fallback Logic**: Automatically suggests and swaps candidates if an invitation is rejected.
5.  **Robust Error Logging**: Centralized error logging to `logs/error.log`.

---

## System Workflows

### 1. Project & Role Setup

1.  **Create Project**: Define the project scope, budget, and duration.
    *   `POST /api/v1/projects`
2.  **AI Role Generation**: AI analyzes the project and creates roles.
    *   `POST /api/v1/roles/:projectId/ai-generate`
3.  **Manual Role Management**: (Optional) Add or modify roles manually.
    *   `GET /api/v1/roles/:projectId`
    *   `POST /api/v1/roles`

### 2. Team Building

1.  **Create Draft Team**: Initialize a team for the project.
    *   `POST /api/v1/teams`
2.  **Generate Suggestions**: AI suggests candidates for each role.
    *   `POST /api/v1/teams/:teamId/suggest`
3.  **Select Candidates**: Manager selects candidates (manual or AI-suggested).
    *   `POST /api/v1/teams/:teamId/select-candidate`

### 3. Invitation & Confirmation

1.  **Send Invitations**: Triggers invites to all selected members.
    *   `POST /api/v1/teams/:teamId/send-invitations`
    *   *Updates Team Status*: `DRAFT` -> `INVITATIONS_SENT`
2.  **Respond to Invite**: Candidate accepts or rejects.
    *   `POST /api/v1/invitations/:invitationId/respond` (`ACCEPTED` / `REJECTED`)
    *   *If All Accept*: Team Status -> `CONFIRMED`
    *   *If One Rejects*: Team Status -> `FAILED` & **Notification Created**

### 4. Auto Fallback (Recovery)

1.  **Notification**: Manager receives a `FALLBACK_SUGGESTION` notification on rejection.
    *   `GET /api/v1/notifications`
2.  **Trigger Fallback**: Manager accepts the fallback suggestion.
    *   `POST /api/v1/teams/:teamId/fallback`
    *   *Action*: Swaps the rejected member with the suggested one.
    *   *Result*: Sends a new invitation and resets Team Status to `INVITATIONS_SENT`.

---

## Error Handling & Logging

*   **API Errors**: Returned in a standard JSON format:
    ```json
    {
      "success": false,
      "message": "Error description",
      "errors": [],
      "stack": "..." (Development only)
    }
    ```
*   **Logging**: All system errors are logged to `logs/error.log` with timestamp, route, method, and stack trace.

---

## Detailed Testing

For detailed API testing steps, refer to the [Postman Guide](postman_guide.md) (check Artifacts).
