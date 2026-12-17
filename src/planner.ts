import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { contentToText } from "./text";

export async function createPlan(
  model: ChatGoogleGenerativeAI,
  task: string
): Promise<string> {
  const response = await model.invoke([
    new SystemMessage(
      "You are the planning part of a coding agent. " +
        "Write a short numbered plan with 3 to 6 steps. " +
        "Do not use tools. Do not write code. " +
        "Each step must be concrete and testable."
    ),
    new HumanMessage(`Task: ${task}`),
  ]);

  const plan = contentToText(response.content).trim();

  return plan || "1. Inspect the workspace.\n2. Complete the task.\n3. Verify the result.";
}