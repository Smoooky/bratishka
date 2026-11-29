import { CHAR_W, COLORS, drawFrame, drawText, LINE_H, VIEW_H, VIEW_W } from './theme';

export interface DialogBoxState {
  speaker: string;
  text: string;
  portrait?: string | null;
  /** Сколько символов текста уже открыто (typewriter); undefined → весь текст. */
  progress?: number;
}

/** Сколько символов открыто за elapsed секунд при скорости cps (кламп 0..textLength). */
export function typewriter(
  textLength: number,
  elapsedSeconds: number,
  charsPerSecond: number,
): number {
  const k = Math.floor(elapsedSeconds * charsPerSecond);
  return Math.max(0, Math.min(textLength, k));
}

/** Простой перенос по словам под maxChars символов в строку. */
export function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line === '') {
      line = word;
    } else if (line.length + 1 + word.length <= maxChars) {
      line += ` ${word}`;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

const PORTRAIT_COLORS = [
  '#ff7b00',
  '#ffa502',
  '#2ed573',
  '#70a1ff',
  '#e59838',
  '#ff4757',
  '#c084fc',
  '#f472b6',
];

/** Детерминированный цвет портрета по имени спикера. */
export function speakerColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PORTRAIT_COLORS[h % PORTRAIT_COLORS.length];
}

/** Рамка диалога снизу с typewriter-прогрессом (T4-04). */
export function render(ctx: CanvasRenderingContext2D, state: DialogBoxState): void {
  const { speaker, text } = state;
  const portrait = state.portrait ?? null;
  const progress = state.progress ?? text.length;
  const k = Math.max(0, Math.min(text.length, progress));
  const visible = text.slice(0, k);
  const done = k >= text.length;

  const x = 4;
  const w = VIEW_W - 8;
  const h = 44;
  const y = VIEW_H - h - 4;
  drawFrame(ctx, x, y, w, h);

  // Портрет-плейсхолдер: квадрат с цветом по спикеру (или силуэт без портрета).
  const px = x + 4;
  const py = y + 5;
  const ps = 14;
  ctx.fillStyle = portrait ? speakerColor(speaker) : COLORS.panelDim;
  ctx.fillRect(px, py, ps, ps);

  drawText(ctx, speaker, px + ps + 4, y + 3, 'left', COLORS.accent);

  const tx = px + ps + 4;
  const ty = y + 15;
  // ширина текста: от tx до правого края рамки минус отступ (в глифах по CHAR_W px)
  const maxChars = Math.max(12, Math.floor((x + w - 6 - tx) / CHAR_W));
  const lines = wrapText(visible, maxChars);
  for (let i = 0; i < lines.length; i++) {
    drawText(ctx, lines[i], tx, ty + i * LINE_H, 'left', COLORS.text);
  }

  // Подсказка «▼» в конце, когда typewriter завершён.
  if (done) {
    drawText(ctx, '▼', VIEW_W - 10, y + h - LINE_H - 2, 'right', COLORS.accent);
  }
}

/** Меню выбора реплик: список над нижней границей, активный пункт подсвечен. */
export function renderChoices(
  ctx: CanvasRenderingContext2D,
  choices: string[],
  selected: number,
): void {
  const itemH = 12;
  const y = VIEW_H - choices.length * itemH - 10;
  drawText(ctx, '— выбор —', 16, y - 13, 'left', COLORS.dim);
  for (let i = 0; i < choices.length; i++) {
    const isSel = i === selected;
    if (isSel) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(14, y + i * itemH - 2, choices[i].length * CHAR_W + 14, 11);
      ctx.globalAlpha = 1;
      drawText(ctx, choices[i], 18, y + i * itemH, 'left', '#ffffff');
    } else {
      drawText(ctx, choices[i], 18, y + i * itemH, 'left', COLORS.text);
    }
  }
}
