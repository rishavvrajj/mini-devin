import { describe, expect, test } from "bun:test";
import {
    buildPrRequest,
    createPullRequest,
    explainPrError,
    getDefaultBranch,
    type FetchFn,
} from "../src/github/pr";

type FetchCall = { url: string; init?: RequestInit };

function fakeFetch(
    body: unknown,
    status = 200,
): { fn: FetchFn; calls: FetchCall[] } {
    const calls: FetchCall[] = [];
    const fn: FetchFn = async (url, init) => {
        calls.push({ url, init });
        return new Response(JSON.stringify(body), { status });
    };
    return { fn, calls };
}

const ref = { owner: "acme", repo: "widgets" };
const input = {
    ref,
    token: "tok123",
    head: "mini-devin/fix-heading-1000",
    base: "main",
    title: "Fix heading",
    body: "Change the main heading to TESTING",
};

describe("buildPrRequest", () => {
    test("targets the repo's pulls endpoint with POST", () => {
        const { url, init } = buildPrRequest(input);

        expect(url).toBe("https://api.github.com/repos/acme/widgets/pulls");
        expect(init.method).toBe("POST");
    });

    test("carries the token and GitHub API version header", () => {
        const { init } = buildPrRequest(input);
        const headers = init?.headers as Record<string, string>;

        expect(headers.Authorization).toBe("Bearer tok123");
        expect(headers["X-GitHub-Api-Version"]).toBe("2022-11-28");
    });

    test("serializes head, base and title into the body", () => {
        const { init } = buildPrRequest(input);
        const body = JSON.parse(String(init?.body));

        expect(body.head).toBe("mini-devin/fix-heading-1000");
        expect(body.base).toBe("main");
        expect(body.title).toBe("Fix heading");
    });
});

describe("explainPrError", () => {
    test("maps common failures to actionable text", () => {
        expect(explainPrError(401)).toContain("GITHUB_TOKEN");
        expect(explainPrError(422)).toContain("no diff between branches");
    });
});

describe("createPullRequest", () => {
    test("returns html_url from a 201 response", async () => {
        const { fn } = fakeFetch(
            { html_url: "https://github.com/acme/widgets/pull/7" },
            201,
        );

        expect(await createPullRequest(input, fn)).toBe(
            "https://github.com/acme/widgets/pull/7",
        );
    });

    test("throws a classified error on 422", async () => {
        const { fn } = fakeFetch({ message: "Validation Failed" }, 422);

        await expect(createPullRequest(input, fn)).rejects.toThrow(
            "no diff between branches",
        );
    });
});

describe("getDefaultBranch", () => {
    test("reads default_branch from the repo response", async () => {
        const { fn, calls } = fakeFetch({ default_branch: "develop" });

        expect(await getDefaultBranch(ref, "tok123", fn)).toBe("develop");
        expect(calls[0]?.url).toContain("/repos/acme/widgets");
    });
});