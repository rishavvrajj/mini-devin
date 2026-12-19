import type { AgentResult } from "../agent/agent";
import { parseRepoUrl, redactToken } from "../git/workflow";

export type RunInput = { repo: string; prompt: string };

export type AgentRunner = (
  prompt: string,
  options: { repoUrl: string },
) => Promise<AgentResult>;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function parseRunInput(raw: unknown): RunInput {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Body must be a JSON object");
  }

  const body = raw as Record<string, unknown>;
  const repo = typeof body.repo === "string" ? body.repo.trim() : "";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";

  if (!repo) throw new Error("repo is required");
  if (!prompt) throw new Error("prompt is required");

  // Reject non-GitHub URLs before starting a run.
  parseRepoUrl(repo);

  return { repo, prompt };
}

// One route: POST /run with { repo, prompt }.
export function createRunHandler(run: AgentRunner) {
  return async function handle(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    if (pathname !== "/run") {
      return json({ error: "Not found" }, 404);
    }
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ error: "Body must be valid JSON" }, 400);
    }

    let input: RunInput;
    try {
      input = parseRunInput(raw);
    } catch (error) {
      return json({ error: errorMessage(error) }, 400);
    }

    try {
      const result = await run(input.prompt, { repoUrl: input.repo });

      return json({
        prUrl: result.prUrl ?? null,
        branch: result.branch ?? null,
        workspace: result.workspace,
        summary: result.summary,
      });
    } catch (error) {
      const rawError = errorMessage(error);
      const safe = redactToken(rawError, process.env.GITHUB_TOKEN ?? "");
      return json({ error: safe }, 500);
    }
  };
}
