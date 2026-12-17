import { runAgent } from "./agent/agent";

const args = process.argv.slice(2);
const task = args.join(" ").trim();

if (!task) {
    console.log('Usage: bun run src/index.ts "your task here"');
    process.exit(1);
}

runAgent(task).catch((error) => {
    console.error("Something went wrong:");
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
})