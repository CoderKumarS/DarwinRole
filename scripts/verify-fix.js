import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Load .env first
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

async function verifyFix() {
    console.log("Verifying AI Service fix...");

    // Dynamic import to ensure env vars are loaded
    const { aiService } = await import("../dist/service/ai.service.js");

    try {
        const mockProject = {
            name: "Test Project",
            description: "A simple web application for testing.",
            duration: "1 month",
            budget: 5000,
            tags: ["React", "Node.js"]
        };

        console.log("Calling generateRoles...");
        const result = await aiService.generateRoles(mockProject);
        console.log("Result received successfully!");
        // console.log(JSON.stringify(result, null, 2));

        if (result.roles && result.roles.length > 0) {
            console.log("First role:", result.roles[0].roleName);
            console.log("VERIFICATION SUCCESSFUL");
        } else {
            console.error("VERIFICATION FAILED: No roles returned");
            process.exit(1);
        }

    } catch (error) {
        console.error("VERIFICATION FAILED with error:", error);
        process.exit(1);
    }
}

verifyFix();
