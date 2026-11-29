/**
 * Мирные прохожие: 3 варианта в зимней одежде, приглушённые палитры —
 * фон, не отвлекающий от драки. Без снаряжения.
 */
import { drawSprite } from '../atlas';
import { drawRig, type PoseName, type Rig } from './rig';
import { CIVILIAN_SHEETS } from './sheets';
import type { CivilianKind } from '../../entities/CivilianAI';

/** Три зимних рига прохожих: ушанка / кепка / капюшон. */
export const CIVILIAN_RIGS: readonly Rig[] = [
  // синяя куртка + ушанка
  {
    palette: {
      face: '#c8a06a',
      headwear: '#3a3a4a',
      torso: '#5a6b8a',
      trim: '#8a7a4a',
      legs: '#2a3240',
      arms: '#5a6b8a',
      hands: '#c8a06a',
      gear: '#6a5a4a',
    },
    headwear: 'ushanka',
    gear: 'none',
  },
  // коричневая куртка + кепка
  {
    palette: {
      face: '#c8a06a',
      headwear: '#4a3a2a',
      torso: '#6b5a4a',
      trim: '#8a8a7a',
      legs: '#2a2a30',
      arms: '#6b5a4a',
      hands: '#c8a06a',
      gear: '#6a5a4a',
    },
    headwear: 'cap',
    gear: 'none',
  },
  // серо-зелёная парка + капюшон
  {
    palette: {
      face: '#c8a06a',
      headwear: '#3a4444',
      torso: '#4a5a5a',
      trim: '#7a8a8a',
      legs: '#23282e',
      arms: '#4a5a5a',
      hands: '#c8a06a',
      gear: '#6a5a4a',
    },
    headwear: 'hood',
    gear: 'none',
  },
];

/** Пиксельный примитив (канвас-пиксели, P=1). */
function p(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
}

/** Масти собак для собачников. */
const DOG_COLORS = ['#4a3a2a', '#2a2a30', '#5a4a3a'];

/** Маленькая собака на поводке у ног прохожего (анимация шага по phase). */
function drawDog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  phase: number,
  color: string,
): void {
  const s = Math.sin(phase * Math.PI * 2);
  const legA = s > 0 ? 1 : 0; // ноги в противофазе
  p(ctx, x - 3, y - 4, 6, 3, color); // корпус
  p(ctx, x + 2, y - 5, 3, 3, color); // голова
  p(ctx, x + 4, y - 5, 1, 1, '#0a0c12'); // глаз
  p(ctx, x - 4, y - 5, 1, 2, color); // хвост
  p(ctx, x - 2, y - 1, 1, 2 - legA, '#0a0c12'); // передняя лапа
  p(ctx, x + 1, y - 1, 1, 1 + legA, '#0a0c12'); // задняя лапа
  // поводок от руки хозяина к собаке
  p(ctx, x - 4, y - 4, 6, 1, '#8a7a4a');
  void facing;
}

/**
 * Отрисовка прохожего. variant выбирает риг, kind — поведение:
 * 'chat' — стоит и болтает (поза talk), 'dog' — рядом собака.
 */
export function drawCivilianSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  variant: number,
  flash?: string,
  kind: CivilianKind = 'walker',
  pose?: PoseName,
): void {
  const rig = CIVILIAN_RIGS[variant % 3];
  const phase = (step * 0.4 + variant * 0.3) % 1;
  const poseName: PoseName = pose ?? (kind === 'chat' ? 'talk' : 'walk');
  const sheet = CIVILIAN_SHEETS[variant % CIVILIAN_SHEETS.length];
  // Атлас спечён в 2× и уже содержит `rig.scale`, поэтому в мире — ровно 0.5.
  const drawn = drawSprite(ctx, { sheetId: sheet.id, anim: poseName, x, y, time: step, facing, scale: 0.5, tint: flash });
  if (!drawn) drawRig(ctx, x, y, facing, rig, poseName, phase, flash);
  if (kind === 'dog') drawDog(ctx, x + facing * 9, y, facing, phase, DOG_COLORS[variant % DOG_COLORS.length]);
}
