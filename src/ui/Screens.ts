import type { Ending } from '../contracts/save-state';
import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';

/** Экран смерти (T4-08): рестарт чекпоинта. */
export function renderDeath(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'ТЫ ПОГИБ', VIEW_W / 2, 72, 'center', COLORS.danger);
  drawText(ctx, 'загрузка чекпоинта...', VIEW_W / 2, 88, 'center', COLORS.dim);
}

/** Провал таймера (T4-08): «Ты не успел». */
export function renderGameOverTimer(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'Ты не успел', VIEW_W / 2, 72, 'center', COLORS.danger);
  drawText(ctx, '00:00', VIEW_W / 2, 88, 'center', COLORS.text);
}

const ENDINGS: Record<Ending, { label: string; sub: string; color: string }> = {
  light: { label: 'СВЕТЛЫЙ ФИНАЛ', sub: 'брат рядом', color: COLORS.ok },
  neutral: { label: 'НЕЙТРАЛЬНЫЙ ФИНАЛ', sub: 'каждый сам за себя', color: COLORS.text },
  dark: { label: 'ТЁМНЫЙ ФИНАЛ', sub: 'тьма внутри и снаружи', color: COLORS.danger },
};

/** Экраны концовок (T4-09): три варианта с разными подписями/цветами. */
export function renderEnding(ctx: CanvasRenderingContext2D, ending: Ending): void {
  const e = ENDINGS[ending];
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'ФИНАЛ', VIEW_W / 2, 64, 'center', COLORS.dim);
  drawText(ctx, e.label, VIEW_W / 2, 80, 'center', e.color);
  drawText(ctx, e.sub, VIEW_W / 2, 96, 'center', COLORS.text);
}
