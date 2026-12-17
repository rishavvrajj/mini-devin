import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { AIMessage, BaseMessage } from "@langchain/core/messages";
import { SYSTEM_PROMPT, buildAgentInput } from "../agent/prompt";
import { contentToText } from "../utils/text";

export type DryRunModel = {
  invoke: (messages: BaseMessage[]) => Promise<AIMessage>;
};

export async function previewToolCalls(
  modelWithTools: DryRunModel,
  task: string,
  plan: string
): Promise<string[]> {
  const messages: BaseMessage[] = [
    new SystemMessage(SYSTEM_PROMPT),
    new HumanMessage(buildAgentInput(task, plan)),
  ];

  const response = await modelWithTools.invoke(messages);

  if (response.tool_calls && response.tool_calls.length > 0) {
    return response.tool_calls.map(
      (call) => `${call.name}: ${JSON.stringify(call.args)}`
    );
  }

  return [contentToText(response.content)];
}