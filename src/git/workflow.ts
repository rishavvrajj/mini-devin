import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type RepoRef = { owner: string; repo: string };
export type GitRunner = (args: string[], cwd: string) => Promise<string>;

// ---------- PURE ----------

export function parseRepoUrl(input: string): RepoRef {
  const cleaned = input.trim().replace(/\.git\/?$/, "").replace(/\/$/, "");
  const patterns = [
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)$/i,
    /^git@github\.com:([^/]+)\/([^/]+)$/i,
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match?.[1] && match[2]) {
      return { owner: match[1], repo: match[2] };
    }
  }

  throw new Error(`Unsupported GitHub repository URL: ${input}`);
}

export function buildAuthenticatedUrl(ref: RepoRef, token: string): string {
  return `https://x-access-token:${encodeURIComponent(token)}@github.com/${ref.owner}/${ref.repo}.git`;
}

export function redactToken(text: string, token: string): string {
  if (!token) return text;

  return text
    .split(encodeURIComponent(token))
    .join("***REDACTED***")
    .split(token)
    .join("***REDACTED***");
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "task"
  );
}

export function buildBranchName(task: string, stamp = Date.now()): string {
  return `mini-devin/${slugify(task)}-${stamp}`;
}

// ---------- SIDE-EFFECT BOUNDARY ----------

const realGitRunner: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
  });

  return (stdout || stderr).trim();
};

// ---------- WORKFLOW ----------

export async function cloneRepository(
  url: string,
  targetDir: string,
  runner: GitRunner = realGitRunner,
): Promise<string> {
  await runner(["clone", url, targetDir], process.cwd());
  return targetDir;
}

export async function configureIdentity(
  repoDir: string,
  runner: GitRunner = realGitRunner,
): Promise<void> {
  await runner(["config", "user.name", "Mini Devin"], repoDir);
  await runner(
    ["config", "user.email", "mini-devin@users.noreply.github.com"],
    repoDir,
  );
}

export async function createFeatureBranch(
  branch: string,
  repoDir: string,
  base: string,
  runner: GitRunner = realGitRunner,
): Promise<void> {
  await runner(["checkout", "-b", branch, `origin/${base}`], repoDir);
}

export async function hasChanges(
  repoDir: string,
  runner: GitRunner = realGitRunner,
): Promise<boolean> {
  return (await runner(["status", "--porcelain"], repoDir)).trim().length > 0;
}

export async function commitChanges(
  message: string,
  repoDir: string,
  runner: GitRunner = realGitRunner,
): Promise<string> {
  await runner(["add", "-A"], repoDir);
  await runner(["commit", "-m", message], repoDir);
  return runner(["rev-parse", "--short", "HEAD"], repoDir);
}

export async function setRemoteUrl(
  remote: string,
  url: string,
  repoDir: string,
  runner: GitRunner = realGitRunner,
): Promise<void> {
  await runner(["remote", "set-url", remote, url], repoDir);
}

export async function pushBranch(
  branch: string,
  repoDir: string,
  runner: GitRunner = realGitRunner,
): Promise<void> {
  await runner(["push", "-u", "origin", branch], repoDir);
}