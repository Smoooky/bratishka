/** Экраны-оверлеи: задержание, «извиниться/сражаться», достижения. */

import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';
import { ACHIEVEMENTS } from '../systems/Achievements';
import type { ArrestOption } from '../systems/Arrest';

function drawList(
  ctx: CanvasRenderingContext2D,
  title: string,
  items: { label: string; available: boolean }[],
  selected: number,
): void {
  const h = 24 + items.length * 12;
  const y = Math.floor((VIEW_H - h) / 2);
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(30, y, VIEW_W - 60, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = COLORS.border;
  ctx.fillRect(30, y, VIEW_W - 60, 1);
  ctx.fillRect(30, y + h - 1, VIEW_W - 60, 1);
  drawText(ctx, title, VIEW_W / 2, y + 5, 'center', COLORS.accent);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const prefix = i === selected ? '▶ ' : '  ';
    const color = !it.available ? COLORS.dim : i === selected ? COLORS.accent : COLORS.text;
    drawText(ctx, prefix + it.label, VIEW_W / 2, y + 20 + i * 12, 'center', color);
  }
}

/** Задержание: OPTIONS из Arrest.arrestOptions(), недоступные тусклые. */
export function renderArrest(
  ctx: CanvasRenderingContext2D,
  title: string,
  options: ArrestOption[],
  selected: number,
): void {
  drawList(ctx, title, options, selected);
}

/** Столкновение с прохожим: извиниться / сражаться. */
export function renderBump(ctx: CanvasRenderingContext2D, selected: number): void {
  drawList(ctx, 'ВЫ ЗАДЕЛИ ПРОХОЖЕГО', [
    { label: 'Извиниться', available: true },
    { label: 'Сражаться', available: true },
  ], selected);
}

/** Достижения: 12,id/заголовок, выполненные отмечены. */
export function renderAchievements(
  ctx: CanvasRenderingContext2D,
  unlocked: readonly string[],
  selected: number,
): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'ДОСТИЖЕНИЯ', VIEW_W / 2, 6, 'center', COLORS.accent);
  const first = Math.max(0, Math.min(ACHIEVEMENTS.length - 6, selected - 2));
  for (let i = 0; i < Math.min(6, ACHIEVEMENTS.length - first); i++) {
    const a = ACHIEVEMENTS[first + i];
    const done = unlocked.includes(a.id);
    const y = 22 + i * 15;
    drawText(
      ctx,
      `${done ? '★' : '☆'} ${a.title}`,
      VIEW_W / 2,
      y,
      'center',
      first + i === selected ? COLORS.accent : done ? COLORS.ok : COLORS.dim,
    );
  }
  drawText(ctx, `${unlocked.length} / ${ACHIEVEMENTS.length}`, VIEW_W / 2, VIEW_H - 14, 'center', COLORS.text);
  drawText(ctx, '▲▼ — выбор · ESC — назад', VIEW_W / 2, VIEW_H - 10, 'center', COLORS.dim);
}
