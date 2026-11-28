import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';

/** Обучающая плашка-подсказка (T4-10): полупрозрачная, со стрелкой. */
export function renderHint(ctx: CanvasRenderingContext2D, text: string): void {
  const w = Math.max(64, Math.min(200, text.length * 5 + 16));
  const h = 22;
  const x = Math.floor((VIEW_W - w) / 2);
  const y = VIEW_H - h - 14;

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;

  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);

  drawText(ctx, text, VIEW_W / 2, y + 5, 'center', COLORS.text);
  drawText(ctx, '▲', VIEW_W / 2, y - 9, 'center', COLORS.accent);
}
