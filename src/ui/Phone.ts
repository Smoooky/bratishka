import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';

export interface PhoneState {
  title: string;
  lines: string[];
}

/** Экран приложения курьера (T4-12): телефон с заголовком и строками. */
export function renderPhone(ctx: CanvasRenderingContext2D, state: PhoneState): void {
  const pw = 128;
  const ph = 150;
  const px = Math.floor((VIEW_W - pw) / 2);
  const py = Math.floor((VIEW_H - ph) / 2);

  // Корпус телефона.
  ctx.fillStyle = COLORS.panelDim;
  ctx.fillRect(px - 3, py - 3, pw + 6, ph + 6);

  // Экран.
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(px, py, pw, ph);

  // Заголовок приложения.
  ctx.fillStyle = COLORS.accent;
  ctx.fillRect(px, py, pw, 14);
  drawText(ctx, state.title, px + pw / 2, py + 2, 'center', COLORS.bg);

  // Строки (СМС / заказы), максимум по высоте экрана.
  const maxLines = 12;
  for (let i = 0; i < state.lines.length && i < maxLines; i++) {
    drawText(ctx, state.lines[i], px + 4, py + 20 + i * 10, 'left', COLORS.text);
  }
}
