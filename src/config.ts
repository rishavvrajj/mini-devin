import path from "node:path";

function readBoolean(name: string): boolean {
  const value = process.env[name]?.toLowerCase();

  return value === "1" || value === "true" || value === "yes";
}

export const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE ?? "mini-devin-sandbox:latest";

export const DEBUG = readBoolean("DEBUG");
export const PROJECT_ROOT = process.cwd();
export const WORKSPACE_DIR = path.resolve(PROJECT_ROOT, "workspace");
export const MAX_STEPS = 20;