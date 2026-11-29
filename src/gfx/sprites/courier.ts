/** Курьер: риг из частей тела (эталон для остальных персонажей). */
import { drawRig, type PoseName, type Rig } from './rig';

/** Палитра курьера: тёмная куртка, оранжевый короб — фирменный силуэт. */
export const COURIER_RIG: Rig = {
  palette: {
    face: '#3a2a20',
    headwear: '#0e1526',
    torso: '#1b2740',
    trim: '#dfe6e9',
    legs: '#0e1526',
    arms: '#1b2740',
    hands: '#c8a06a',
    gear: '#ff7b00',
  },
  headwear: 'hood',
  gear: 'box',
};

/** Тимур (союзник в Акте VI) — светлая куртка без короба. */
export const TIMUR_RIG: Rig = {
  palette: {
    face: '#3a2a20',
    headwear: '#4a3a5a',
    torso: '#4a5a7a',
    trim: '#ffd166',
    legs: '#2a3240',
    arms: '#4a5a7a',
    hands: '#c8a06a',
    gear: '#8a7a4a',
  },
  headwear: 'ushanka',
  gear: 'none',
};

/**
 * Отрисовка курьера по позе. Совместима со старым drawCourier:
 * step — фаза анимации (время), flicker — мерцание i-frames, flash — tint.
 */
export function drawCourierSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  pose: PoseName,
  flicker: boolean,
  flash?: string,
): void {
  if (flicker && Math.floor(step * 8) % 2 === 0) return;
  const phase = (step * 0.4) % 1;
  drawRig(ctx, x, y, facing, COURIER_RIG, pose, phase, flash);
}

/** Тимур-союзник. */
export function drawAllySprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
): void {
  drawRig(ctx, x, y, facing, TIMUR_RIG, 'walk', (step * 0.4) % 1);
}
