import { DEBUG } from "../config";

export const logger = {
  section(title: string): void {
    console.log(`\n=== ${title} ===\n`);
  },

  info(message: string): void {
    console.log(message);
  },

  step(step: number, maxSteps: number): void {
    console.log(`\n--- Step ${step}/${maxSteps} ---`);
  },

  tool(action: string, target?: string): void {
    console.log(target ? `${action}: ${target}` : `${action}`);
  },

  success(message: string): void {
    console.log(`[SUCCESS]: ${message}`);
  },

  warn(message: string): void {
    console.warn(`[ALERT]: ${message}`);
  },

  error(message: string): void {
    console.error(`[ERROR]: ${message}`);
  },

  debug(message: string): void {
    if (DEBUG) {
      console.log(`[BUG]: ${message}`);
    }
  },
};