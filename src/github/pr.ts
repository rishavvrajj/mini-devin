import type { RepoRef } from "../git/workflow";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;
export type PrRequest = { url: string; init: RequestInit };

export type PullRequestInput = {
  ref: RepoRef;
  token: string;
  head: string;
  base: string;
  title: string;
  body: string;
};

// PURE: request builders
export function buildPrRequest(input: PullRequestInput): PrRequest {
  return {
    url: `https://api.github.com/repos/${input.ref.owner}/${input.ref.repo}/pulls`,
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: input.title,
        head: input.head,
        base: input.base,
        body: input.body,
      }),
    },
  };
}

export function buildRepoRequest(ref: RepoRef, token: string): PrRequest {
  return {
    url: `https://api.github.com/repos/${ref.owner}/${ref.repo}`,
    init: {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
  };
}

// PURE: turn opaque status codes into messages a human can act on.
export function explainPrError(status: number): string {
  switch (status) {
    case 401:
      return "GitHub authentication failed (check GITHUB_TOKEN)";
    case 403:
      return "GitHub access forbidden (token scope or rate limit)";
    case 404:
      return "Repository not found or token lacks access";
    case 422:
      return "GitHub rejected the request (no diff between branches, or PR already exists)";
    default:
      return `GitHub request failed with status ${status}`;
  }
}

// SIDE-EFFECT BOUNDARY: injectable fetch
export async function getDefaultBranch(
  ref: RepoRef,
  token: string,
  fetchFn: FetchFn = fetch,
): Promise<string> {
  const { url, init } = buildRepoRequest(ref, token);
  const response = await fetchFn(url, init);
  const data = (await response.json()) as {
    default_branch?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(
      explainPrError(response.status) +
        (data.message ? `: ${data.message}` : ""),
    );
  }

  return data.default_branch ?? "main";
}

export async function createPullRequest(
  input: PullRequestInput,
  fetchFn: FetchFn = fetch,
): Promise<string> {
  const { url, init } = buildPrRequest(input);
  const response = await fetchFn(url, init);
  const data = (await response.json()) as {
    html_url?: string;
    message?: string;
  };

  if (!response.ok) {
    throw new Error(
      explainPrError(response.status) +
        (data.message ? `: ${data.message}` : ""),
    );
  }

  if (!data.html_url) throw new Error("GitHub did not return a PR URL.");
  return data.html_url;
}