import dotenv from "dotenv";

dotenv.config();

export const config = {
  openai: {
    apiKey: process.env.OPENAI_API_KEY || "",
    model: process.env.OPENAI_MODEL || "gpt-4",
  },
  brave: {
    apiKey: process.env.BRAVE_API_KEY || "",
  },
  openweather: {
    apiKey: process.env.OPENWEATHER_API_KEY || "",
  },
};

// Validation des variables d'environnement requises
const requiredEnvVars = [
  "OPENAI_API_KEY",
  "BRAVE_API_KEY",
  "OPENWEATHER_API_KEY",
];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

