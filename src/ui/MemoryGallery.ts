import { COLORS, drawText, VIEW_H, VIEW_W } from './theme';

export interface MemoryEntry {
  id: string;
  title: string;
  seen: boolean;
}

/** Галерея воспоминаний (T4-11): 7 слотов, силуэт если не seen. */
export function renderGallery(
  ctx: CanvasRenderingContext2D,
  memories: MemoryEntry[],
  selected: number,
): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'ВОСПОМИНАНИЯ', VIEW_W / 2, 8, 'center', COLORS.accent);

  const slot = 40;
  const gap = 4;
  const total = memories.length * slot + Math.max(0, memories.length - 1) * gap;
  let x = Math.floor((VIEW_W - total) / 2);
  const y = 28;

  for (let i = 0; i < memories.length; i++) {
    drawSlot(ctx, x, y, slot, memories[i], i === selected);
    x += slot + gap;
  }

  const sel = memories[selected];
  if (sel) {
    drawText(ctx, sel.seen ? sel.title : '???', VIEW_W / 2, 104, 'center', sel.seen ? COLORS.text : COLORS.dim);
  }
}

function drawSlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  m: MemoryEntry,
  isSel: boolean,
): void {
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, size, size);

  if (m.seen) {
    // «Фото» воспоминания — цветная плашка.
    ctx.fillStyle = COLORS.accentSoft;
    ctx.fillRect(x + 6, y + 6, size - 12, size - 12);
  } else {
    // Силуэт (голова + плечи) для неоткрытого воспоминания.
    ctx.fillStyle = COLORS.panelDim;
    ctx.fillRect(x + 15, y + 4, 10, 6);
    ctx.fillRect(x + 11, y + 10, 18, 22);
  }

  if (isSel) {
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(x - 1, y - 1, size + 2, 1);
    ctx.fillRect(x - 1, y + size, size + 2, 1);
    ctx.fillRect(x - 1, y - 1, 1, size + 2);
    ctx.fillRect(x + size, y - 1, 1, size + 2);
  }
}
