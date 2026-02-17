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

  async generateRoles(projectData: any) {
    const prompt = `
Project Details:
Name: ${projectData.name}
Description: ${projectData.description}
Duration: ${projectData.duration}
Budget: ${projectData.budget}
Tags: ${projectData.tags?.join(", ")}

Generate required technical roles in this format:

{
  "roles": [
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
    return JSON.parse(result as string);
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
      const parsed = JSON.parse(result as string);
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

    Respond strictly in JSON:
    {
      "riskLevel": "LOW | MEDIUM | HIGH",
      "issues": ["List of potential risks..."],
      "strengths": ["List of team strengths..."],
      "recommendation": "Strategic advice to lower risk..."
    }
`;

    try {
      const result = await this.callLLM(prompt);
      const parsed = JSON.parse(result as string);
      return {
        riskLevel: parsed.riskLevel || "medium", // Default to medium if missing
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
        recommendation: parsed.recommendation || "Review team composition manually."
      };
    } catch (e) {
      console.error("AI Analyze Team Risk Error:", e);
      return {
        riskLevel: "HIGH",
        issues: ["AI Analysis Failed"],
        strengths: [],
        recommendation: "Manual review required due to system error."
      };
    }
  }
}

export const aiService = new AIService();
