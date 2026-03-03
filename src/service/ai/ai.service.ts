import { GoogleGenerativeAI } from "@google/generative-ai";
import { ApiError } from "#utils/apiError.js";

class AIService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor() {
    if (!process.env.GEMINI_API_KEY) {
      throw new ApiError(400, "GEMINI_API_KEY missing");
    }

    this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
      model: "gemini-flash-latest",
      systemInstruction: "You are an expert workforce planning AI. Always return strictly valid JSON. No extra explanation."
    });
  }

  private async callLLM(prompt: string) {
    try {
      const result = await this.model.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json"
        }
      });
      return result.response.text();
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      throw new ApiError(500, `AI Service Error: ${error.message}`);
    }
  }

  /** Strip markdown code fences that Gemini sometimes wraps JSON in, then parse */
  private parseJSON(raw: string): any {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  }

  async generateRoles(projectData: any, existingRoles: any[] = [], teamName?: string, teamType?: string) {
    const existingRolesContext = existingRoles.map(r => ({
      id: r._id,
      roleName: r.roleName,
      description: r.description,
      requiredSkills: r.requiredSkills
    }));

    const prompt = `
      Project Details:
      Name: ${projectData.name}
      Description: ${projectData.description}
      Tags: ${projectData.keywords?.join(", ")}
      Complexity Level: ${projectData.complexityLevel}
      Budget: ${projectData.budget}
      Duration: ${projectData.duration}
      
      ${teamName ? `Target Team Name: ${teamName}` : ''}
      ${teamType ? `Target Team Type: ${teamType}` : ''}

      Existing Roles in Database:
      ${JSON.stringify(existingRolesContext, null, 2)}

      Task:
      Identify which existing roles are suitable for this project and what new roles are needed.
      Provide only the IDs of the recommended existing roles.
      For new roles, provide full details.

      Respond strictly in this format:
      {
        "recommendedExistingRoleIds": ["id1", "id2"],
        "newRoles": [
          {
            "roleName": "",
            "description": "",
            "requiredSkills": [
              { "skillName": "", "minimumLevel": 1 }
            ],
            "numberOfPositions": 1,
            "priorityLevel": 1
          }
        ]
      }
    `;

    const result = await this.callLLM(prompt);
    return this.parseJSON(result as string);
  }

  async analyzeCandidate(data: any) {
    const prompt = `
    Analyze this candidate for the project role:

    Project: ${data.projectName}
    Role: ${data.roleName}
    Required Skills: ${JSON.stringify(data.requiredSkills)}

    Candidate Profile:
    - Skills: ${JSON.stringify(data.skills)}
    - Workload: ${data.currentWorkloadPercentage}% (Lower is better)
    - Performance Rating: ${data.performanceRating} (1-5, 5 is best)
    - Past Success: ${data.pastSuccessRating ? data.pastSuccessRating : 'N/A'}

    Task:
    Evaluate if this candidate is a good fit.
    - Consider skill overlap, workload capacity, and performance.
    - Provide a confidence score (0-100).
    - Provide a short reasoning (max 2 sentences).

    Respond strictly in JSON:
    {
      "reasoning": "...",
      "confidenceScore": 85
    }
`;

    try {
      const result = await this.callLLM(prompt);
      const parsed = this.parseJSON(result as string);
      return {
        reasoning: parsed.reasoning || "AI assessment unavailable",
        confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 50
      };
    } catch (e) {
      console.error("AI Analyze Candidate Error:", e);
      return { reasoning: "AI analysis failed", confidenceScore: 0 };
    }
  }

  async analyzeTeamRisk(data: any) {
    const prompt = `
    Analyze the risk level of this team composition:

    Project: ${data.projectName}
    Duration: ${data.duration}
    Budget: ${data.budget ? data.budget : 'N/A'}

    Team Members:
    ${JSON.stringify(data.members, null, 2)}

    Risk Analysis Task:
    1. Check for single points of failure (lack of skill redundancy).
    2. Check for high workload (burnout risk).
    3. Check for skill gaps against project requirements.
    4. Assess overall experience balance.

    Respond strictly in JSON (no markdown, no code fences):
    {
      "riskLevel": "LOW or MEDIUM or HIGH",
      "riskScore": 45,
      "confidenceScore": 80,
      "stabilityScore": 60,
      "issues": ["issue 1", "issue 2"],
      "strengths": ["strength 1", "strength 2"],
      "recommendation": "Strategic advice to lower risk..."
    }
`;

    try {
      const result = await this.callLLM(prompt);
      const rawText = result as string;
      console.log("AI raw response (first 300 chars):", rawText.substring(0, 300));
      const parsed = this.parseJSON(rawText);
      return {
        riskLevel: parsed.riskLevel || "MEDIUM",
        riskScore: typeof parsed.riskScore === 'number' ? parsed.riskScore : 50,
        confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 50,
        stabilityScore: typeof parsed.stabilityScore === 'number' ? parsed.stabilityScore : 50,
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
        recommendation: parsed.recommendation || "Review team composition manually."
      };
    } catch (e: any) {
      // Rethrow infrastructure errors (rate limits, API failures) — don't mask them with fake data
      if (e?.statusCode) {
        throw e;
      }
      // Only fall back for JSON parse failures
      console.error("AI Analyze Team Risk parse error:", e?.message);
      return {
        riskLevel: "MEDIUM" as const,
        riskScore: 50,
        confidenceScore: 50,
        stabilityScore: 50,
        issues: ["Analysis incomplete — could not parse AI response"],
        strengths: [],
        recommendation: "Please try again."
      };
    }
  }
}

export const aiService = new AIService();
