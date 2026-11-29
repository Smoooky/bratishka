import { CHAR_W, COLORS, drawText, VIEW_H, VIEW_W } from './theme';

/** Обучающая плашка-подсказка (T4-10). `subtle` — тусклая строка с треугольниками-указателями. */
export function renderHint(ctx: CanvasRenderingContext2D, text: string, subtle = false): void {
  if (subtle) {
    const tw = text.length * CHAR_W;
    const total = 14 + 6 + tw; // треугольники + отступ + текст
    const x = Math.floor((VIEW_W - total) / 2);
    const ty = VIEW_H - 13;
    // треугольники ▲ ▼
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(x + 2, ty, 4, 1); // ▲ верх
    ctx.fillRect(x + 3, ty + 1, 2, 1);
    ctx.fillRect(x + 2, ty + 5, 4, 1); // ▼ низ
    ctx.fillRect(x + 3, ty + 6, 2, 1);
    drawText(ctx, text, x + 20, VIEW_H - 12, 'left', COLORS.dim);
    return;
  }
  const w = Math.max(64, Math.min(180, text.length * CHAR_W + 14));
  const h = 14;
  const x = Math.floor((VIEW_W - w) / 2);
  const y = VIEW_H - h - 12;
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  drawText(ctx, text, VIEW_W / 2, y + 3, 'center', COLORS.text);
}
