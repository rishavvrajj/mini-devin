import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function runGit(
    args: string[],
    cwd: string
): Promise<string> {
    const { stdout, stderr } = await execFileAsync("git", args, {
        cwd,
        maxBuffer: 10 * 1024 * 1024,
    });

    return (stdout || stderr).trim();
}

export async function cloneRepo(
    repoUrl: string,
    targetDir: string
): Promise<string> {
    await runGit(["clone", repoUrl, targetDir], process.cwd());
    return targetDir;
}

export async function createBranch(
    branchName: string,
    repoDir: string
): Promise<string> {
    await runGit(["checkout", "-b", branchName], repoDir);
    return branchName;
}

export async function commitAll(message: string, repoDir: string): Promise<string> {
    await runGit(["add", "-A"], repoDir);
    await runGit(["commit", "-m", message], repoDir);
    return runGit(["rev-parse", "--short", "HEAD"], repoDir);
}

export async function pushBranch(
    branchName: string,
    repoDir: string
): Promise<string> {
    await runGit(["push", "-u", "origin", branchName], repoDir);

    return branchName
}