import { describe, expect, test } from "bun:test";
import type { AgentResult } from "../src/agent/agent";
import { createRunHandler } from "../src/server/route";

const result: AgentResult = {
  summary: "done",
  workspace: "workspace/example",
  branch: "mini-devin/example",
  prUrl: "https://github.com/o/r/pull/1",
};

const post = (path: string, body: unknown): Request =>
  new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("POST /run", () => {
  test("only the /run route exists", async () => {
    const handler = createRunHandler(async () => result);
    const res = await handler(post("/other", { repo: "x", prompt: "y" }));

    expect(res.status).toBe(404);
  });

  test("only POST is allowed", async () => {
    const handler = createRunHandler(async () => result);
    const res = await handler(new Request("http://localhost/run"));

    expect(res.status).toBe(405);
  });

  test("rejects invalid JSON", async () => {
    const handler = createRunHandler(async () => result);
    const res = await handler(
      new Request("http://localhost/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not json",
      }),
    );

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("Body must be valid JSON");
  });

  test("requires repo and prompt", async () => {
    const handler = createRunHandler(async () => result);
    const res = await handler(post("/run", { repo: "https://github.com/o/r" }));

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("prompt is required");
  });

  test("rejects non-GitHub repos", async () => {
    const handler = createRunHandler(async () => result);
    const res = await handler(
      post("/run", { repo: "https://example.com/o/r", prompt: "do it" }),
    );

    expect(res.status).toBe(400);
  });

  test("runs the agent and returns the PR URL", async () => {
    let seen: unknown;
    const handler = createRunHandler(async (prompt, options) => {
      seen = { prompt, options };
      return result;
    });

    const res = await handler(
      post("/run", {
        repo: "https://github.com/o/r",
        prompt: "Change the main heading to TESTING",
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      prUrl: result.prUrl,
      branch: result.branch,
      workspace: result.workspace,
      summary: result.summary,
    });
    expect(seen).toEqual({
      prompt: "Change the main heading to TESTING",
      options: { repoUrl: "https://github.com/o/r" },
    });
  });
});
