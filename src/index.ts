import { runAgent } from "./agent/agent";
import { logger } from "./utils/logger";
import { getModelConfig } from "./utils/model";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const task = args
    .filter((arg) => arg !== "--dry-run")
    .join(" ")
    .trim();

if (!task) {
    console.log('Usage: bun run src/index.ts [--dry-run] "your task here"');
    process.exit(1);
}

try {
    getModelConfig();
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
}

runAgent(task, { dryRun }).catch((error) => {
    logger.error("Something went wrong:");
    logger.error(error instanceof Error ? error.message : error);
    process.exit(1);
})