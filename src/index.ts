import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { BaseMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { readFileTool, readWorkspaceFile } from "./tools/read-file";
import { writeFileTool, writeWorkspaceFile } from "./tools/write-file";
import { listFilesTool, listWorkspaceFiles } from "./tools/list-files";
import { editFileTool, editWorkspaceFile } from "./tools/edit-file";
import { runCommandTool, runWorkspaceCommand } from "./tools/run-command";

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

    return String(content ?? "");
}

const modelWithTools = model.bindTools([
    readFileTool,
    writeFileTool,
    listFilesTool,
    editFileTool,
    runCommandTool
]);

async function main() {
    const messages: BaseMessage[] = [
        new SystemMessage(
            "You are Mini Devin, a helpful coding assistant. " +
            "You can list, read, write, and edit files inside the workspace. " +
            "You can run tests with run_workspace_command. Always read a file " +
            "before editing it. If tests fail, read the error and try to fix it."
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
                } else if (call.name === "list_workspace_files") {
                    const directory = String(call.args.directory ?? ".");
                    console.log(`Listing: ${directory}`);
                    const files = await listWorkspaceFiles(directory);
                    result = files.length > 0 ? files.join("\n") : "No files found.";
                } else if (call.name === "edit_workspace_file") {
                    const oldText = String(call.args.oldText ?? "");
                    const newText = String(call.args.newText ?? "");
                    console.log(`Editing: ${filePath}`);
                    result = await editWorkspaceFile(filePath, oldText, newText);
                } else if (call.name === "run_workspace_command") {
                    const command = String(call.args.command ?? "");
                    console.log(`Running: ${command}`);
                    result = await runWorkspaceCommand(command);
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

    console.log(`\n${contentToText(response.content)}`);
}

main().catch((error) => {
    console.error("Something went wrong:");
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});