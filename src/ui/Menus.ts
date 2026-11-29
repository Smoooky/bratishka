import { CHAR_W, COLORS, drawText, FONT, VIEW_H, VIEW_W } from './theme';

export interface ActEntry {
  act: number;
  title: string;
  unlocked: boolean;
}

export interface SettingsState {
  /** Громкость 0..100. */
  volume: number;
  /** Доступность: тряска экрана (docs/04 §6.10, U-04). */
  screenShake: boolean;
  /** Доступность: вспышки мигалок (фоточувствительность). */
  flashes: boolean;
}

/** Перемещение курсора меню: цикл по кругу + кламп (T4-05). */
export function menuCursor(dy: number, current: number, length: number): number {
  if (length <= 0) return 0;
  const n = ((current + dy) % length + length) % length;
  return n;
}

/** Title + главное меню (T4-05). `transparent` — не заливать фон (под ним menu_bg). `time` — для анимации. */
export function renderTitle(
  ctx: CanvasRenderingContext2D,
  items: string[],
  selected: number,
  transparent = false,
  time = 0,
): void {
  if (!transparent) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // логотип: крупно, справа, без рамки (без save/restore — только fillText, docs/03 §1)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '14px "Pixelify Sans", monospace';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('БРАТИШКА', 196, 40);
  ctx.font = FONT;
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('новогодняя ночь', 196, 58);
  renderMenuList(ctx, items, selected, 84, time);
}

/** Пауза поверх игры (T4-06). */
export function renderPause(
  ctx: CanvasRenderingContext2D,
  items: string[],
  selected: number,
): void {
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.globalAlpha = 1;
  drawText(ctx, 'ПАУЗА', VIEW_W / 2, 56, 'center', COLORS.accent);
  renderMenuList(ctx, items, selected, 84);
}

/** Настройки: громкость, доступность (T4-06). */
export function renderSettings(
  ctx: CanvasRenderingContext2D,
  settings: SettingsState,
  selected: number,
): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'НАСТРОЙКИ', VIEW_W / 2, 40, 'center', COLORS.accent);

  const items = [
    `Громкость      ${settings.volume}`,
    `Тряска экрана  ${settings.screenShake ? 'ВКЛ' : 'ВЫКЛ'}`,
    `Вспышки        ${settings.flashes ? 'ВКЛ' : 'ВЫКЛ'}`,
    'Управление',
    'Назад',
  ];
  const itemH = 12;
  for (let i = 0; i < items.length; i++) {
    const isSel = i === selected;
    drawText(ctx, (isSel ? '▶ ' : '  ') + items[i], VIEW_W / 2, 72 + i * itemH, 'center', isSel ? COLORS.accent : COLORS.text);
  }
}

/** Выбор акта (T4-07): закрытые акты затемнены. */
export function renderActSelect(
  ctx: CanvasRenderingContext2D,
  acts: ActEntry[],
  selected: number,
): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'ВЫБОР АКТА', VIEW_W / 2, 16, 'center', COLORS.accent);

  const itemH = 12;
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i];
    const isSel = i === selected;
    const label = a.unlocked ? `АКТ ${a.act} — ${a.title}` : `АКТ ${a.act} — [закрыто]`;
    const color = a.unlocked ? (isSel ? COLORS.accent : COLORS.text) : COLORS.dim;
    drawText(ctx, (isSel ? '▶ ' : '  ') + label, VIEW_W / 2, 40 + i * itemH, 'center', color);
  }
}

/** Строки экрана «Управление». */
export const CONTROLS_ROWS: readonly string[] = [
  'Движение — WASD / стрелки',
  'Удар — Z · Короб — X · Прыжок — Space',
  'Уклон — C · Бег — Shift',
  'Еда — Q · Действие — E',
  'Задания — Tab · Пауза — Esc',
];

/** Экран управления (Esc → Настройки → Управление). */
export function renderControls(ctx: CanvasRenderingContext2D, selected: number): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'УПРАВЛЕНИЕ', VIEW_W / 2, 24, 'center', COLORS.accent);
  for (let i = 0; i < CONTROLS_ROWS.length; i++) {
    const isSel = i === selected;
    drawText(
      ctx,
      (isSel ? '▶ ' : '  ') + CONTROLS_ROWS[i],
      VIEW_W / 2,
      52 + i * 14,
      'center',
      isSel ? COLORS.accent : COLORS.text,
    );
  }
  drawText(ctx, 'ESC — назад', VIEW_W / 2, VIEW_H - 12, 'center', COLORS.dim);
}

function renderMenuList(
  ctx: CanvasRenderingContext2D,
  items: string[],
  selected: number,
  startY: number,
  time = 0,
): void {
  const itemH = 12;
  for (let i = 0; i < items.length; i++) {
    const isSel = i === selected;
    const y = startY + i * itemH;
    if (isSel) {
      // пульсирующая подсветка активного пункта (ширина по тексту)
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      const w = items[i].length * CHAR_W + 10;
      ctx.globalAlpha = 0.18 + 0.3 * pulse;
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(VIEW_W / 2 - w / 2, y - 2, w, 11);
      ctx.globalAlpha = 1;
      drawText(ctx, items[i], VIEW_W / 2, y, 'center', '#ffffff');
    } else {
      drawText(ctx, items[i], VIEW_W / 2, y, 'center', COLORS.dim);
    }
  }
}
