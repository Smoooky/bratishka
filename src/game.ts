import type { PlatformAdapter } from './platform/PlatformAdapter';

/**
 * Game entry point. Placeholder from the scaffold: clears the canvas.
 * The engine core replaces this file.
 */
export function startGame(canvas: HTMLCanvasElement, _platform: PlatformAdapter): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
