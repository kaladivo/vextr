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
    const release = this.take(client);
    try {
      return await job();
    } finally {
      release();
    }
  }

  /** For a job that ends elsewhere. Call the result when it does. Calling it again changes nothing. */
  take(client: string): () => void {
    const own = this.runningByClient.get(client) ?? 0;
    if (this.running >= this.max || own >= this.maxPerClient) throw busy();
    this.running++;
    this.runningByClient.set(client, own + 1);
    let isRunning = true;
    return () => {
      if (isRunning) this.release(client);
      isRunning = false;
    };
  }

  private release(client: string): void {
    this.running--;
    const left = (this.runningByClient.get(client) ?? 0) - 1;
    if (left > 0) this.runningByClient.set(client, left);
    else this.runningByClient.delete(client);
  }
}

const busy = (): ApiError => rateLimited("Busy, try again", 5);
