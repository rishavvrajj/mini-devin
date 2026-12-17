import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { contentToText } from "../utils/text";

export type VerificationResult = {
  passed: boolean;
  reason: string;
};

export async function verifyTask(
  model: ChatGoogleGenerativeAI,
  task: string,
  plan: string,
  actionLog: string,
  finalAnswer: string
): Promise<VerificationResult> {
  const response = await model.invoke([
    new SystemMessage(
      "You are a strict reviewer for a coding agent. " +
        "Decide whether the task was actually completed, based only on " +
        "the task, plan, actions, and final answer. " +
        "Reply in exactly this format:\n" +
        "STATUS: PASS\n" +
        "REASON: one short sentence\n\n" +
        "Use STATUS: FAIL if an action is missing, a file was not verified, " +
        "or the final answer claims something the actions do not support."
    ),
    new HumanMessage(
      `Task:\n${task}\n\n` +
        `Plan:\n${plan}\n\n` +
        `Actions taken:\n${actionLog || "(no tools were used)"}\n\n` +
        `Final answer:\n${finalAnswer}`
    ),
  ]);

  const text = contentToText(response.content).trim();
  const passed = /STATUS:\s*PASS/i.test(text);
  const reasonMatch = text.match(/REASON:\s*(.+)/i);
  const reason = reasonMatch?.[1]?.trim() ?? text;

  return { passed, reason };
}