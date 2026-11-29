import { CHAR_W, COLORS, drawText, FONT, VIEW_H, VIEW_W } from './theme';

/** Обучающая плашка-подсказка (T4-10). `subtle` — тусклая строка с треугольниками-указателями. */
export function renderHint(ctx: CanvasRenderingContext2D, text: string, subtle = false): void {
  if (subtle) {
    // треугольники ▲ ▼ вместо стрелок; крупнее и ярче, текст — тусклый
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const arrows = '▲ ▼';
    const aw = 20;
    const tw = text.length * CHAR_W;
    const x = Math.floor((VIEW_W - (aw + 6 + tw)) / 2);
    ctx.font = '10px "Pixelify Sans", monospace';
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(arrows, x, VIEW_H - 14);
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(text, x + aw + 6, VIEW_H - 12);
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
