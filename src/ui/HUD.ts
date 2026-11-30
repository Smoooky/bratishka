import type { SaveState } from '../contracts/save-state';
import { firstUsableItem, itemLabel } from '../systems/Items';
import { COLORS, drawBar, drawText, VIEW_H, VIEW_W } from './theme';

/** Долг брата до слома (docs/02 §5.4): фиксированная сумма. */
const DEBT = 5_000_000;

/** Игровые минуты → «ЧЧ:ММ» (1385 → «23:05», 1440 → «00:00»). */
export function minutesToClock(minutes: number): string {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Звёзды розыска, кламп 0..3 (docs/02 §4.2). */
export function starCount(heat: number): number {
  return Math.max(0, Math.min(3, Math.floor(heat)));
}

/** Число с пробелами-тысячами: 5000000 → «5 000 000». */
export function formatMoney(value: number): string {
  return Math.floor(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** HUD 320×180 (T4-01…T4-03, docs/04 §6.10). */
export function render(ctx: CanvasRenderingContext2D, save: SaveState): void {
  // тёмная подложка под верхний HUD: красный «ДОЛГ» читается поверх светлых окон дома
  // (две полосы вместо градиента — работает и на no-op ctx в тестах)
  ctx.fillStyle = 'rgba(6, 10, 20, 0.65)';
  ctx.fillRect(0, 0, VIEW_W, 14);
  ctx.fillStyle = 'rgba(6, 10, 20, 0.34)';
  ctx.fillRect(0, 14, VIEW_W, 10);

  // HP + стамина: подписи слева, полоски правее
  drawText(ctx, 'HP', 4, 4, 'left', COLORS.text);
  drawBar(ctx, 16, 5, 56, 4, save.hp / 100, COLORS.hp);
  drawText(ctx, 'СТ', 4, 13, 'left', COLORS.text);
  drawBar(ctx, 16, 14, 56, 4, save.stamina / 100, COLORS.stamina);

  // Намёк голода — маленький значок, без чисел (docs/04 §6.10).
  if (save.hunger < 33) hungerIcon(ctx, 4, 23);

  // Таймер по центру — всегда виден и идёт
  const late = save.timeMinutes >= 1425;
  drawText(
    ctx,
    minutesToClock(save.timeMinutes),
    VIEW_W / 2,
    3,
    'center',
    late ? COLORS.danger : COLORS.text,
  );

  // Звёзды розыска под таймером (0..3).
  stars(ctx, VIEW_W / 2, 13, starCount(save.policeHeat));

  moneyPanel(ctx, save);

  // Слот расходника: Q — использовать (docs/16 §6.2)
  const item = firstUsableItem(save.inventory);
  drawText(ctx, `[Q] ${itemLabel(item)}`, 4, VIEW_H - 12, 'left', item ? COLORS.ok : COLORS.dim, 0.5);
}

function hungerIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = COLORS.hunger;
  ctx.fillRect(x, y, 1, 2);
  ctx.fillRect(x + 2, y, 1, 2);
  ctx.fillRect(x + 4, y, 1, 2);
  ctx.fillRect(x, y + 2, 5, 1);
  ctx.fillRect(x + 2, y + 3, 1, 3);
}

function stars(ctx: CanvasRenderingContext2D, cx: number, y: number, count: number): void {
  if (count <= 0) return;
  const size = 5;
  const gap = 2;
  const total = count * size + (count - 1) * gap;
  let x = Math.floor(cx - total / 2);
  for (let i = 0; i < count; i++) {
    star(ctx, x, y);
    x += size + gap;
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = COLORS.danger;
  ctx.fillRect(x + 2, y, 1, 1);
  ctx.fillRect(x + 1, y + 1, 3, 1);
  ctx.fillRect(x, y + 2, 5, 1);
  ctx.fillRect(x + 1, y + 3, 3, 1);
  ctx.fillRect(x + 2, y + 4, 1, 1);
}

function moneyPanel(ctx: CanvasRenderingContext2D, save: SaveState): void {
  const x = VIEW_W - 4;
  if (!save.moneyCounterBroken) {
    drawText(ctx, `долг: ${formatMoney(DEBT)} ₽`, x, 3, 'right', COLORS.danger);
    drawText(ctx, `собрано: ${formatMoney(save.money)} ₽`, x, 13, 'right', COLORS.text);
  } else {
    brokenCounter(ctx, x - 60, 3, 60, 18);
  }
}

/** Треснувшая рамка счётчика без числа (после слома). */
function brokenCounter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COLORS.danger;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  crack(ctx, x + 8, y + 3, 14, 7);
  crack(ctx, x + w - 20, y + h - 9, 12, 6);
}

function crack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = COLORS.danger;
  const steps = Math.max(2, Math.floor(w / 2));
  for (let i = 0; i < steps; i++) {
    ctx.fillRect(x + i * 2, y + Math.floor((i * h) / steps), 2, 1);
  }
}
