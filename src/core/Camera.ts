/** Камера и целочисленное масштабирование (docs/03 §1: 320×180, множители ×2/×4/×6). */

export const VIEW_W = 320;
export const VIEW_H = 180;

export class Camera {
  x = 0;
  constructor(private readonly levelLength: number) {}

  /** Следует за целью, не выходя за границы уровня. */
  follow(px: number): void {
    const max = Math.max(0, this.levelLength - VIEW_W);
    this.x = Math.min(Math.max(px - VIEW_W / 2, 0), max);
  }
}

/** Целочисленный множитель под окно (минимум 1, максимум 6). */
export function integerScale(windowW: number, windowH: number): number {
  const s = Math.floor(Math.min(windowW / VIEW_W, windowH / VIEW_H));
  return Math.min(Math.max(s, 1), 6);
}
