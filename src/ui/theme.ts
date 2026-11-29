/**
 * Общая тема UI: палитра, шрифт и низкоуровневые примитивы.
 * Рисование строго fillRect/fillText — без DOM и путей канваса (docs/03 §1).
 */

export { VIEW_W, VIEW_H } from '../core/Camera';

export const COLORS = {
  bg: '#06080f',
  panel: '#0d1326',
  panelDim: '#191d2b',
  border: '#262c3f',
  text: '#dfe6e9',
  dim: '#aeb6bd',
  accent: '#ff7b00',
  accentSoft: '#ffa502',
  danger: '#ff4757',
  ok: '#2ed573',
  hp: '#ff4757',
  stamina: '#ffa502',
  hunger: '#e59838',
} as const;

/** Моноширинный 8px, Pixelify Sans — пиксельный, с кириллицей (docs/04 §6.10). */
export const FONT = '8px "Pixelify Sans", monospace';

/** Приблизительная ширина глифа 8px моноширинного — для переноса строк. */
export const CHAR_W = 5;
export const LINE_H = 9;

/** Текст с выравниванием (fillText). */
export function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(str, x, y);
}

/** Прямоугольная рамка (панель + бордюр) через fillRect. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = COLORS.border;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
}

/** Полоска ресурса (фон + заполнение по ratio 0..1). */
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
): void {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  const r = Math.max(0, Math.min(1, ratio));
  if (r > 0) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.floor(w * r), h);
  }
}
