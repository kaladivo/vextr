import { rateLimited, type ApiError } from "./errors";

/** Runs a few jobs at once, lets some more wait in order and refuses the rest. */
export class Queue {
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly maxRunning: number,
    private readonly maxWaiting: number,
  ) {}

  async run<T>(job: () => Promise<T>): Promise<T> {
    if (this.running < this.maxRunning) this.running++;
    else await this.waitForTurn();
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.running--;
    }
  }

  private waitForTurn(): Promise<void> {
    if (this.waiting.length >= this.maxWaiting) throw busy();
    return new Promise((resolve) => this.waiting.push(resolve));
  }
}

/** Caps the jobs running at once, in total and per client, for jobs that cost memory while waiting. */
export class Slots {
  private readonly runningByClient = new Map<string, number>();
  private running = 0;

  constructor(
    private readonly max: number,
    private readonly maxPerClient: number,
  ) {}

  async run<T>(client: string, job: () => Promise<T>): Promise<T> {
    const own = this.runningByClient.get(client) ?? 0;
    if (this.running >= this.max || own >= this.maxPerClient) throw busy();
    this.running++;
    this.runningByClient.set(client, own + 1);
    try {
      return await job();
    } finally {
      this.running--;
      this.release(client);
    }
  }

  private release(client: string): void {
    const left = (this.runningByClient.get(client) ?? 0) - 1;
    if (left > 0) this.runningByClient.set(client, left);
    else this.runningByClient.delete(client);
  }
}

export const busy = (): ApiError => rateLimited("Busy, try again", 5);
