import { afterAll } from "bun:test";

const tasks: (() => Promise<void> | void)[] = [];

export const cleanUpLater = (task: () => Promise<void> | void): void => void tasks.push(task);

// Preloaded, because an afterAll in a shared module only runs for the first file importing it.
afterAll(async () => {
  for (const task of tasks.splice(0)) await task();
});
