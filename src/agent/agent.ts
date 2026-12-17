import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { MAX_STEPS, SYSTEM_PROMPT } from "../config"
import { contentToText } from "../text";
import { createPlan } from "../planner";
import { verifyTask } from "../verifier";
import { readFileTool, readWorkspaceFile } from "../tools/read-file";
import { writeFileTool, writeWorkspaceFile } from "../tools/write-file";
import { listFilesTool, listWorkspaceFiles } from "../tools/list-files";
import { editFileTool, editWorkspaceFile } from "../tools/edit-file";
import { runCommandTool, runWorkspaceCommand } from "../tools/run-command";

function createModel(): ChatGoogleGenerativeAI {
    const apiKey = process.env.GOOGLE_API_KEY;
    const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    if (!apiKey) {
        throw new Error("Missing GOOGLE_API_KEY in .env");
    }

    return new ChatGoogleGenerativeAI({
        apiKey,
        model: modelName,
        temperature: 0,
    })
}

export async function runAgent(task: string): Promise<void> {
    const model = createModel();

    const modelWithTools = model.bindTools([
        readFileTool,
        writeFileTool,
        listFilesTool,
        editFileTool,
        runCommandTool
    ]);

    async function runToolLoop(
        messages: BaseMessage[],
        actionLog: string[]
    ): Promise<AIMessage> {
        let step = 0;
        let response = await modelWithTools.invoke(messages);

        while (
            response.tool_calls &&
            response.tool_calls.length > 0 &&
            step < MAX_STEPS
        ) {
            step++;
            console.log(`\n--- Step ${step}/${MAX_STEPS} ---`)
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

                actionLog.push(
                    `Tool: ${call.name}\n` +
                    `Input: ${JSON.stringify(call.args)}\n` +
                    `Result: ${result.slice(0, 800)}`
                );

                messages.push(
                    new ToolMessage({
                        content: result,
                        tool_call_id: call.id ?? "",
                    })
                )
            }

            response = await modelWithTools.invoke(messages);
        }

        return response;
    }

    console.log("Planning...\n");
    const plan = await createPlan(model, task);
    console.log(plan);
    console.log("\n--- Executing plan ---\n");

    const messages: BaseMessage[] = [
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(
            `Task: ${task}\n\nPlan:\n${plan}\n\n` +
            "Follow this plan. Use tools when needed. " +
            "If the plan stops making sense, adapt it."
        ),
    ];

    const actionLog: string[] = [];
    let response = await runToolLoop(messages, actionLog);

    if (response.tool_calls && response.tool_calls.length > 0) {
        console.log(
            `\nStopped after ${MAX_STEPS} steps. ` +
            "The task may be too large. Try breaking it into smaller tasks."
        );
        return;
    }

    let finalText = contentToText(response.content);

    console.log("\nVerifying result...\n");

    let verification = await verifyTask(
        model,
        task,
        plan,
        actionLog.join("\n\n"),
        finalText
    );

    if (!verification.passed) {
        console.log(`Varification faile: ${verification.reason}`)
        console.log("Giving Mini Devin one chance to fix it...\n")

        messages.push(response);
        messages.push(
            new HumanMessage(
                `Verification failed: ${verification.reason}\n\n` +
                "Fix the problem using the available tools." +
                "Do not just claim it is fixed. Verify your work." +
                "Then give a short final answer."
            )
        );

        response = await runToolLoop(messages, actionLog);

        if (response.tool_calls && response.tool_calls.length > 0) {
            console.log(
                `\nStopped after ${MAX_STEPS} steps during the retry. ` +
                "Try a smaller task."
            )
            return;
        }

        finalText = contentToText(response.content);

        console.log("\nRe-verifying result...\n")

        verification = await verifyTask(
            model,
            task,
            plan,
            actionLog.join("\n\n"),
            finalText
        );
    }

    console.log(`\n${finalText || "Gemini returned no text."}`);

    if (verification.passed) {
        console.log(`Verification passed: ${verification.reason}`);
    } else {
        console.log(`\nVerification faile after retry: ${verification.reason}`);
        console.log("The task my need to be split into smaller steps.");
    }
}
