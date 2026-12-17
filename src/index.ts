import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { BaseMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { readFileTool, readWorkspaceFile } from "./tools/read-file";

const projectName = "Mini Devin";
const version = "0.1.0";

const args = process.argv.slice(2);
const task = args.join(" ").trim();

const apiKey = process.env.GOOGLE_API_KEY;
const modelName = process.env.GEMINI_MODEL;


if (!task) {
    console.log('Usage: bun run src/index.ts "your task here"');
    process.exit(1);
}

if (!apiKey) {
    console.error("Missing GOOGLE_API_KEY in .env");
    process.exit(1);
}

if (!modelName) {
    console.error("Missing GEMINI_MODEL in .env");
    process.exit(1);
}

const model = new ChatGoogleGenerativeAI({
    apiKey,
    model: modelName,
    temperature: 0,
})

const modelWithTools = model.bindTools([readFileTool]);

function contentToText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }

        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }

        return "";
      })
      .join("");
  }

  return String(content);
}

async function main() {
    const messages: BaseMessage[] = [
        new SystemMessage(
            "You are Mini Devin, a helpful coding assistant. " +
            "You can read files inside the workspace folder using the " +
            "read_workspace_file tool. Use the tool when the user asks about " +
            "a file. Be concise and practical."
        ),
        new HumanMessage(task),
    ];

    let response = await modelWithTools.invoke(messages);

    while (response.tool_call_chunks && (response.tool_calls?.length ?? 0) > 0) {
        messages.push(response);

        for (const call of response.tool_calls ?? []) {
            const filePath = String(call.args.filePath ?? "");
            console.log(`Reading: ${filePath}`);

            let result: string;

            try {
                result = await readWorkspaceFile(filePath);
            } catch (error) {
                result = `Error: ${error instanceof Error ? error.message : String(error)}`
            }

            messages.push(
                new ToolMessage({
                    content: result,
                    tool_call_id: call.id ?? "",
                })
            )
        }

        response = await modelWithTools.invoke(messages);
    }

    console.log(`\n${contentToText(response.content)}`);
}

main().catch((error) => {
    console.error("Something went wrong:");
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});