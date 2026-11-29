/** Камера и целочисленное масштабирование (docs/03 §1: 320×180, множители ×2/×4/×6). */

export const VIEW_W = 320;
export const VIEW_H = 180;

/** Физический множитель буфера `<canvas>`: 320×180 логических → 640×360 пикселей. */
export const RENDER_SCALE = 2;
/** Размер физического буфера холста. */
export const BUFFER_W = VIEW_W * RENDER_SCALE;
export const BUFFER_H = VIEW_H * RENDER_SCALE;

export class Camera {
  x = 0;
  constructor(public readonly levelLength: number) {}

  /** Следует за целью, не выходя за границы уровня. */
  follow(px: number): void {
    const max = Math.max(0, this.levelLength - VIEW_W);
    this.x = Math.min(Math.max(px - VIEW_W / 2, 0), max);
  }
}

/** Целочисленный множитель под окно от физического буфера (минимум 1, максимум 6). */
export function integerScale(windowW: number, windowH: number, bufferW = BUFFER_W, bufferH = BUFFER_H): number {
  const s = Math.floor(Math.min(windowW / bufferW, windowH / bufferH));
  return Math.min(Math.max(s, 1), 6);
}

/** CSS-вписывание буфера в окно: целый масштаб, а при нехватке места — `contain`. */
export function displaySize(windowW: number, windowH: number): { cssW: number; cssH: number } {
  if (windowW >= BUFFER_W && windowH >= BUFFER_H) {
    const s = integerScale(windowW, windowH);
    return { cssW: BUFFER_W * s, cssH: BUFFER_H * s };
  }
  const k = Math.min(windowW / BUFFER_W, windowH / BUFFER_H);
  return { cssW: Math.max(1, Math.floor(BUFFER_W * k)), cssH: Math.max(1, Math.floor(BUFFER_H * k)) };
}
