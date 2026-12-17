import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { contentToText } from "../utils/text";
import { buildPlannerInput, PLANNER_SYSTEM_PROMPT } from "./prompt";

export async function createPlan(
  model: ChatGoogleGenerativeAI,
  task: string,
  workspaceFiles: string[],
): Promise<string> {
  const response = await model.invoke([
    new SystemMessage(PLANNER_SYSTEM_PROMPT),
    new HumanMessage(buildPlannerInput(task, workspaceFiles)),
  ]);

  const plan = contentToText(response.content).trim();

  return plan || "1. Inspect the workspace.\n2. Complete the task.\n3. Verify the result.";
}