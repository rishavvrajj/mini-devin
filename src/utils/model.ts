import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

export type ModelConfig = {
  apiKey: string;
  modelName: string;
};

export function getModelConfig(): ModelConfig {
  const apiKey = process.env.GOOGLE_API_KEY;
  const modelName = process.env.GEMINI_MODEL;

  if (!apiKey || !modelName) {
    const missing: string[] = [];

    if (!apiKey) {
      missing.push("GOOGLE_API_KEY");
    }

    if (!modelName) {
      missing.push("GEMINI_MODEL");
    }

    throw new Error(
      `Missing environment variable${
        missing.length > 1 ? "s" : ""
      }: ${missing.join(", ")}.\n` +
        "Add them to your .env file. See .env.example for the correct names."
    );
  }

  return { apiKey, modelName };
}

export function createModel(): ChatGoogleGenerativeAI {
  const { apiKey, modelName } = getModelConfig();

  return new ChatGoogleGenerativeAI({
    apiKey,
    model: modelName,
    temperature: 0,
  });
}