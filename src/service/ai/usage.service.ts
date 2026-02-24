import { AIUsage } from "#model/aiUsage.model.js";

interface UsageData {
    projectId?: string;
    tenantId?: string;
    serviceProvider: 'gemini' | 'openai' | 'anthropic';
    feature: 'role_generation' | 'risk_analysis' | 'candidate_matching';
    tokensInput: number;
    tokensOutput: number;
    model: string;
    status?: 'success' | 'failed' | 'rate_limited';
}

class AIUsageService {
    // Pricing per 1k tokens (example for Gemini Flash)
    private prices = {
        'gemini-flash-latest': { input: 0.0001, output: 0.0004 },
        'gemini-pro': { input: 0.0005, output: 0.0015 }
    };

    private calculateCost(model: string, inputTokens: number, outputTokens: number): number {
        const price = this.prices[model as keyof typeof this.prices] || { input: 0, output: 0 };
        return (inputTokens / 1000 * price.input) + (outputTokens / 1000 * price.output);
    }

    async trackUsage(data: UsageData) {
        try {
            const cost = this.calculateCost(data.model, data.tokensInput, data.tokensOutput);

            const doc: Record<string, unknown> = {
                serviceProvider: data.serviceProvider,
                feature: data.feature,
                tokensInput: data.tokensInput,
                tokensOutput: data.tokensOutput,
                aiModel: data.model,
                cost,
                status: data.status ?? 'success',
                requestTimestamp: new Date()
            };

            if (data.projectId) doc.projectId = data.projectId;
            if (data.tenantId) doc.tenantId = data.tenantId;

            await AIUsage.create(doc);
        } catch (error) {
            console.error("Failed to track AI usage:", error);
            // We don't throw here to avoid failing the main request
        }
    }
}

export const aiUsageService = new AIUsageService();

