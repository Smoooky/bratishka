/**
 * Мирные прохожие: 3 варианта в зимней одежде, приглушённые палитры —
 * фон, не отвлекающий от драки. Без снаряжения.
 */
import { drawRig, type Rig } from './rig';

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

/**
 * Отрисовка прохожего: всегда шагает. variant выбирает риг,
 * сдвиг фазы по variant рассинхронизирует толпу.
 */
export function drawCivilianSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  variant: number,
  flash?: string,
): void {
  const rig = CIVILIAN_RIGS[variant % 3];
  drawRig(ctx, x, y, facing, rig, 'walk', (step * 0.4 + variant * 0.3) % 1, flash);
}
