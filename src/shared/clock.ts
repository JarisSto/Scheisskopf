/** Timer, die sich gemeinsam pausieren, beschleunigen und abräumen lassen. */
interface Task { fn: () => void; left: number; since: number; handle: ReturnType<typeof setTimeout> | null }

export class Clock {
  private tasks = new Set<Task>();
  private paused = false;

  /** `scale` 0 = ohne Wartezeit (Tests) */
  constructor(private scale = 1) {}

  after(ms: number, fn: () => void): void {
    const task: Task = { fn, left: ms * this.scale, since: 0, handle: null };
    this.tasks.add(task);
    if (!this.paused) this.run(task);
  }

  pause(on: boolean): void {
    if (on === this.paused) return;
    this.paused = on;
    for (const t of this.tasks) {
      if (!on) { this.run(t); continue; }
      if (t.handle !== null) clearTimeout(t.handle);
      t.left = Math.max(0, t.left - (performance.now() - t.since));
    }
  }

  clear(): void {
    for (const t of this.tasks) if (t.handle !== null) clearTimeout(t.handle);
    this.tasks.clear();
  }

  private run(t: Task): void {
    t.since = performance.now();
    t.handle = setTimeout(() => { this.tasks.delete(t); t.fn(); }, t.left);
  }
}
