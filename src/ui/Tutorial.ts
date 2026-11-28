import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';

/** Обучающая плашка-подсказка (T4-10). `subtle` — тусклая строка без плашки. */
export function renderHint(ctx: CanvasRenderingContext2D, text: string, subtle = false): void {
  if (subtle) {
    ctx.globalAlpha = 0.45;
    drawText(ctx, text, VIEW_W / 2, VIEW_H - 12, 'center', COLORS.dim);
    ctx.globalAlpha = 1;
    return;
  }
  const w = Math.max(64, Math.min(180, text.length * 5 + 14));
  const h = 14;
  const x = Math.floor((VIEW_W - w) / 2);
  const y = VIEW_H - h - 12;
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  drawText(ctx, text, VIEW_W / 2, y + 3, 'center', COLORS.text);
}
