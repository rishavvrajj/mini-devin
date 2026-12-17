import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { BaseMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { readFileTool, readWorkspaceFile } from "./tools/read-file";
import { writeWorkspaceFile } from "./tools/write-file";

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

async function main() {
    const messages: BaseMessage[] = [
        new SystemMessage(
            "You are Mini Devin, a helpful coding assistant. " +
            "You can read files with read_workspace_file and write files " +
            "with write_workspace_file. Only use paths inside the workspace " +
            "folder. Be concise and practical."
        ),
        new HumanMessage(task),
    ];

    let response = await modelWithTools.invoke(messages);

    while (response.tool_calls && response.tool_calls?.length > 0) {
        messages.push(response);

        for (const call of response.tool_calls ?? []) {
            const filePath = String(call.args.filePath ?? "");
            let result: string;

            try {
                if (call.name === "read_workspace_file") {
                    console.log(`Reading: ${filePath}`);
                    result = await readWorkspaceFile(filePath);
                } else if (call.name === "write_workspace_file") {
                    const content = String(call.args.content ?? "");
                    console.log(`Writing: ${filePath}`);
                    result = await writeWorkspaceFile(filePath, content);
                } else {
                    result = `Error: unknown tool ${call.name}`;
                }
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

    console.log(`\n${response.content || "Gemini returned no text."}`);
}

main().catch((error) => {
    console.error("Something went wrong:");
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});