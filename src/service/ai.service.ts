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
Project: ${data.projectName}
Role: ${data.roleName}
Required Skills: ${JSON.stringify(data.requiredSkills)}

Candidate Skills: ${JSON.stringify(data.skills)}
Workload: ${data.currentWorkloadPercentage}%
Performance Rating: ${data.performanceRating}

Respond strictly in JSON:
{
  "reasoning": "",
  "confidenceScore": 0
}
`;

    const result = await this.callLLM(prompt);
    return JSON.parse(result as string);
  }

  async analyzeTeamRisk(data: any) {
    const prompt = `
Project: ${data.projectName}
Duration: ${data.duration}
Members: ${JSON.stringify(data.members)}

Respond strictly in JSON:
{
  "riskLevel": "LOW | MEDIUM | HIGH",
  "issues": [],
  "recommendation": ""
}
`;

    const result = await this.callLLM(prompt);
    return JSON.parse(result as string);
  }
}

export const aiService = new AIService();
