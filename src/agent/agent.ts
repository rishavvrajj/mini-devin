import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import {
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
} from "@langchain/core/messages";
import {
    buildAuthenticatedUrl,
    buildBranchName,
    cloneRepository,
    commitChanges,
    configureIdentity,
    createFeatureBranch,
    hasChanges,
    pushBranch,
    redactToken,
    setRemoteUrl,
    type RepoRef,
    parseRepoUrl,
} from "../git/workflow";
import { createPullRequest, getDefaultBranch } from "../github/pr";
import {
    MAX_STEPS,
    SANDBOX_IMAGE,
    WORKSPACE_DIR,
    getGitHubToken,
} from "../config";
import { contentToText } from "../utils/text";
import { createPlan } from "./planner";
import { verifyTask } from "./verifier";
import { listWorkspaceFiles } from "../tools/list-files";
import { createModel } from "../utils/model";
import { buildAgentInput, SYSTEM_PROMPT } from "./prompt";
import { logger } from "../utils/logger";
import { previewToolCalls } from "../sandbox/dry-run";
import {
    bashTool,
    runBash,
    formatResult,
    type ProcessRunner,
} from "../tools/bash";
import { withDockerSandbox, type DockerOptions } from "../sandbox/docker";

export type AgentOptions = {
    dryRun?: boolean;
    repoUrl?: string;
};

export type AgentResult = {
    summary: string;
    workspace: string;
    branch?: string;
    prUrl?: string;
};

export async function runAgent(
    task: string,
    options: AgentOptions = {},
): Promise<AgentResult> {
    const { dryRun = false, repoUrl } = options;
    const model = createModel();

    // The model only sees one tool: bash. Our code executes it; the model never
    // touches the filesystem or Docker directly.
    const modelWithTools = model.bindTools([bashTool]);

    async function runToolLoop(
        messages: BaseMessage[],
        actionLog: string[],
        runner: ProcessRunner,
    ): Promise<AIMessage> {
        let step = 0;
        let response = await modelWithTools.invoke(messages);

        while (
            response.tool_calls &&
            response.tool_calls.length > 0 &&
            step < MAX_STEPS
        ) {
            step++;
            logger.step(step, MAX_STEPS);
            messages.push(response);

            for (const call of response.tool_calls ?? []) {
                const command = String(call.args.command ?? "");
                logger.debug(`Calling ${call.name} with ${JSON.stringify(call.args)}`);
                const startedAt = Date.now();

                let result: string;

                try {
                    if (call.name === "bash") {
                        logger.tool("Bash", command);
                        // runner decides *where* the command runs (local or Docker).
                        result = formatResult(await runBash(command, repoDir, runner));
                    } else {
                        result = `Error: unknown tool ${call.name}`;
                    }
                } catch (error) {
                    result = `Error: ${error instanceof Error ? error.message : String(error)}`;
                }

                logger.debug(`${call.name} finished in ${Date.now() - startedAt}ms`);

                // Keep a compact audit trail for the verifier.
                actionLog.push(
                    `Tool: ${call.name}\n` +
                    `Input: ${JSON.stringify(call.args)}\n` +
                    `Result: ${result.slice(0, 800)}`,
                );

                messages.push(
                    new ToolMessage({
                        content: result,
                        tool_call_id: call.id ?? "",
                    }),
                );
            }

            response = await modelWithTools.invoke(messages);
        }

        return response;
    }

    // repoDir is what the sandbox mounts and what we commit from.
    // For local runs (no --repo) it defaults to ./workspace.
    let repoDir = WORKSPACE_DIR;
    let ref: RepoRef | undefined;
    let base = "main";
    let branch: string | undefined;
    let token: string | undefined;

    try {
        if (repoUrl) {
            ref = parseRepoUrl(repoUrl);
            token = getGitHubToken();
            base = await getDefaultBranch(ref, token);
            branch = buildBranchName(task);

            // Put cloned repos under ./workspace so you can inspect them locally.
            // We use a per-run folder to avoid mixing repos and to keep .git intact.
            await mkdir(WORKSPACE_DIR, { recursive: true });
            const existing = await readdir(WORKSPACE_DIR).catch(() => [] as string[]);
            const hasJunk = existing.some((name) => name !== ".gitkeep");
            if (hasJunk) {
                logger.warn(
                    `workspace/ is not empty (${existing.length} entries). Using a fresh subfolder to avoid conflicts.`,
                );
            }

            repoDir = path.join(WORKSPACE_DIR, `${ref.owner}-${ref.repo}-${Date.now()}`);

            logger.section("Preparing repository");
            const cleanRemote = `https://github.com/${ref.owner}/${ref.repo}.git`;
            // Clone with a one-shot authenticated URL; restore the clean remote
            // immediately so the token is never stored in .git/config.
            await cloneRepository(buildAuthenticatedUrl(ref, token), repoDir);
            await setRemoteUrl("origin", cleanRemote, repoDir);
            await configureIdentity(repoDir);
            await createFeatureBranch(branch, repoDir, base);
            logger.info(`Workspace: ${path.relative(process.cwd(), repoDir)}`);
            logger.info(`Branch: ${branch} (from ${base})`);
        }

        const sandboxOptions: DockerOptions = {
            container: `mini-devin-${process.pid}-${Date.now()}`,
            image: SANDBOX_IMAGE,
            mountSource: repoDir,
        };

        // withDockerSandbox owns container lifecycle: start -> run -> ALWAYS stop.
        const execute = (messages: BaseMessage[], actionLog: string[]) =>
            withDockerSandbox(sandboxOptions, (runner) =>
                runToolLoop(messages, actionLog, runner),
            );

        logger.section("Planning");
        const workspaceFiles = await listWorkspaceFiles(".", repoDir);
        const plan = await createPlan(model, task, workspaceFiles);
        console.log(plan);

        if (dryRun) {
            logger.section("Dry run: checking requested tool calls");
            const lines = await previewToolCalls(modelWithTools, task, plan);

            for (const line of lines) {
                logger.info(line);
            }

            logger.info(
                "\nDry run complete. No files were created, edited, or deleted.",
            );
            return { summary: "", workspace: repoDir };
        }

        logger.section("Executing Plan");

        const messages: BaseMessage[] = [
            new SystemMessage(SYSTEM_PROMPT),
            new HumanMessage(buildAgentInput(task, plan)),
        ];

        const actionLog: string[] = [];
        let response = await execute(messages, actionLog);

        if (response.tool_calls && response.tool_calls.length > 0) {
            logger.warn(
                `Stopped after ${MAX_STEPS} steps. ` +
                "The task may be too large. Try breaking it into smaller tasks.",
            );
            return { summary: "", workspace: repoDir };
        }

        let finalText = contentToText(response.content);

        logger.section("Verifying result");

        let verification = await verifyTask(
            model,
            task,
            plan,
            actionLog.join("\n\n"),
            finalText,
        );

        if (!verification.passed) {
            logger.warn(`Verification failed: ${verification.reason}`);
            console.log("Giving Mini Devin one chance to fix it...\n");

            messages.push(response);
            messages.push(
                new HumanMessage(
                    `Verification failed: ${verification.reason}\n\n` +
                    "Fix the problem using the available tools. " +
                    "Do not just claim it is fixed. Verify your work. " +
                    "Then give a short final answer.",
                ),
            );

            response = await execute(messages, actionLog);

            if (response.tool_calls && response.tool_calls.length > 0) {
                console.log(
                    `\nStopped after ${MAX_STEPS} steps during the retry. ` +
                    "Try a smaller task.",
                );
                return { summary: finalText, workspace: repoDir };
            }

            finalText = contentToText(response.content);

            logger.section("Re-verifying result");

            verification = await verifyTask(
                model,
                task,
                plan,
                actionLog.join("\n\n"),
                finalText,
            );
        }

        console.log(`\n${finalText || "Gemini returned no text."}`);

        if (verification.passed) {
            logger.success(`Verification passed: ${verification.reason}`);
        } else {
            logger.warn(`Verification failed after retry: ${verification.reason}`);
            console.log("The task may need to be split into smaller steps.");
            return { summary: finalText, workspace: repoDir }; // don't publish a failed task
        }

        // Publishing is orchestrator-owned. The model never runs git.
        if (repoUrl && ref && token && branch) {
            logger.section("Publishing");
            const changed = await hasChanges(repoDir);
            if (!changed) {
                logger.warn("No file changes detected. Skipping commit, push, and PR.");
                return { summary: finalText, branch, workspace: repoDir };
            }

            const sha = await commitChanges(task, repoDir);
            logger.info(`Commit: ${sha}`);

            // Re-authenticate only for the push, then immediately restore the clean URL.
            const cleanRemote = `https://github.com/${ref.owner}/${ref.repo}.git`;
            const authedRemote = buildAuthenticatedUrl(ref, token);
            try {
                await setRemoteUrl("origin", authedRemote, repoDir);
                await pushBranch(branch, repoDir);
            } finally {
                await setRemoteUrl("origin", cleanRemote, repoDir).catch(() => { });
            }
            logger.info(`Pushed: ${branch}`);

            const prUrl = await createPullRequest({
                ref,
                token,
                head: branch,
                base,
                title: task,
                body:
                    `## Task\n${task}\n\n` +
                    `## Agent summary\n${finalText || "(no summary)"}\n`,
            });

            logger.success(`Pull request: ${prUrl}`);
            console.log(prUrl); // the deliverable the user asked for
            return { summary: finalText, branch, workspace: repoDir, prUrl };
        }

        return { summary: finalText, branch, workspace: repoDir };
    } catch (error) {
        const raw = error instanceof Error ? error.message : String(error);
        // Redact before rethrowing: git errors can include the authenticated URL.
        throw new Error(redactToken(raw, token ?? process.env.GITHUB_TOKEN ?? ""));
    }
}
