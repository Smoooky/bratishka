import type { DialogLine } from '../contracts/dialog';

/** Минимальный плеер кат-сцены (docs/09 §3, T3-12): курсор по репликам. */
export class CutscenePlayer {
  private index = 0;

  constructor(public readonly lines: DialogLine[]) {}

  current(): DialogLine | null {
    return this.lines[this.index] ?? null;
  }

  /** Перейти к следующей реплике; null, если конец. */
  advance(): DialogLine | null {
    this.index += 1;
    return this.current();
  }

  get done(): boolean {
    return this.index >= this.lines.length;
  }

  reset(): void {
    this.index = 0;
  }
}
