import { FONT } from './palette';

export function setFont(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.font = `${size}px ${FONT}`;
  ctx.textBaseline = 'top';
}

/** Greedy word wrap by measured width. */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'left',
  shadow = true,
): void {
  ctx.textAlign = align;
  if (shadow) {
    ctx.fillStyle = '#000';
    ctx.fillText(text, Math.floor(x) + 1, Math.floor(y) + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.floor(x), Math.floor(y));
  ctx.textAlign = 'left';
}
