// ---------- background work: card data and price updates run one at a time, and picture downloads wait for them ----------
import { AsyncLocalStorage } from "node:async_hooks";

export type JobId = "cards" | "data" | "prices" | "history";

/** How far a running update is: what it is doing, and how much of that step is done in bytes. */
export type JobProgress = { step: string; done: number | null; total: number | null };
type Job = JobProgress & { id: JobId; label: string; automatic: boolean };
export type JobState = Pick<Job, "id" | "label" | "automatic">;

const current = new AsyncLocalStorage<Job>();

/** Says what the running update is doing. Outside background work (the importer run on its own) it does nothing. */
export function report(step: string, done: number | null = null, total: number | null = null): void {
  reporter()(step, done, total);
}

/** A report function for stream callbacks, which can run outside the update that made them. */
export function reporter(): typeof report {
  const job = current.getStore();
  return (step, done = null, total = null) => {
    if (job) Object.assign(job, { step, done, total });
  };
}

/**
 * Updates take turns in the order they were asked for. Two at once would compete for the database, the drive and the
 * internet connection, and hold up everyone using the program.
 */
export class BackgroundWork {
  private running: Job | null = null;
  private waiting: Array<{ job: Job; start: () => void }> = [];

  /** Runs work when its turn comes. The same update is not added twice: that returns null. */
  add<T>(id: JobId, label: string, work: () => Promise<T>, automatic = false): Promise<T> | null {
    if (this.has(id)) return null;
    const job: Job = { id, label, automatic, step: "", done: null, total: null };
    return new Promise<T>((resolve, reject) => {
      this.waiting.push({ job, start: () => void current.run(job, async () => work()).then(resolve, reject).finally(() => { this.running = null; this.next(); }) });
      this.next();
    });
  }

  private next(): void {
    if (this.running) return;
    const turn = this.waiting.shift();
    if (!turn) return;
    this.running = turn.job;
    turn.start();
  }

  isWaiting(id: JobId): boolean {
    return this.waiting.some((turn) => turn.job.id === id);
  }

  has(id: JobId): boolean {
    return this.running?.id === id || this.isWaiting(id);
  }

  /** Whether an update is running. */
  busy(): boolean {
    return this.running !== null;
  }

  /** Drops the updates that have not started, when the server stops. */
  stop(): void {
    this.waiting = [];
  }

  state(): { running: (JobState & JobProgress) | null; waiting: JobState[] } {
    return {
      running: this.running && { ...this.running },
      waiting: this.waiting.map(({ job: { id, label, automatic } }) => ({ id, label, automatic })),
    };
  }
}
