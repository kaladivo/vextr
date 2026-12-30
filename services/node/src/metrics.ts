import { MINUTE } from "./clock";

/** Logs totals once a minute instead of one line per request, so logs cannot show who did what when. */
export class Metrics {
  private readonly counts = new Map<string, number>();
  private readonly alerted = new Set<string>();
  private readonly timer = setInterval(() => this.flush(), MINUTE * 1000);

  constructor(private readonly write: (line: string) => void = console.log) {}

  count(name: string): void {
    this.counts.set(name, (this.counts.get(name) ?? 0) + 1);
  }

  /** For problems the operator should act on, once a minute. `reason` must never hold user data. */
  alert(reason: string): void {
    if (this.alerted.has(reason)) return;
    this.alerted.add(reason);
    this.write(JSON.stringify({ alert: reason }));
  }

  close(): void {
    clearInterval(this.timer);
    this.flush();
  }

  private flush(): void {
    this.alerted.clear();
    if (this.counts.size === 0) return;
    this.write(JSON.stringify({ counts: Object.fromEntries(this.counts) }));
    this.counts.clear();
  }
}
