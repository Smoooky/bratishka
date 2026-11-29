/**
 * Боссы: 6 ригов с уникальными силуэтами. Все крупнее обычных врагов
 * (scale 1.25), торсы уникальны — босса узнают по силуэту издалека.
 */
import type { BossType } from '../../entities/enemyDefs';
import { drawSprite } from '../atlas';
import { drawRig, type Rig } from './rig';
import { BOSS_BERGMAN_SHIRT_SHEET, BOSS_SHEETS } from './sheets';

/** Собранные риги боссов. Торсы уникальны (проверяется тестом). */
export const BOSS_RIGS: Record<BossType, Rig> = {
  /** Коллектор: кепка, бита, кожанка. */
  BOSS_COLLECTOR: {
    palette: {
      face: '#c8a06a',
      headwear: '#3a2a20',
      torso: '#5a3a2a',
      trim: '#ffd166',
      legs: '#2a2330',
      arms: '#5a3a2a',
      hands: '#c8a06a',
      gear: '#8a6a50',
    },
    headwear: 'cap',
    gear: 'bat',
    scale: 1.25,
  },
  /** Торпеда: боец в толстовке, без оружия — бьёт руками. */
  BOSS_TORPEDA: {
    palette: {
      face: '#c8a06a',
      headwear: '#2a351f',
      torso: '#3a4a2a',
      trim: '#0e1220',
      legs: '#2a2a24',
      arms: '#3a4a2a',
      hands: '#c8a06a',
      gear: '#8a6a50',
    },
    headwear: 'hood',
    gear: 'none',
    scale: 1.25,
  },
  /** Телохранитель: шлем с забралом, щит. */
  BOSS_BODYGUARD: {
    palette: {
      face: '#c8a06a',
      headwear: '#2a2a35',
      torso: '#3a3a4a',
      trim: '#8a9aaa',
      legs: '#23232d',
      arms: '#3a3a4a',
      hands: '#c8a06a',
      gear: '#4a5a6a',
    },
    headwear: 'helmet',
    gear: 'shield',
    scale: 1.25,
  },
  /** Командир: ушанка, бита, массивный (bulk 2). */
  BOSS_COMMANDER: {
    palette: {
      face: '#c8a06a',
      headwear: '#3a3230',
      torso: '#2a3a2a',
      trim: '#ffd166',
      legs: '#232a23',
      arms: '#2a3a2a',
      hands: '#c8a06a',
      gear: '#8a6a50',
    },
    headwear: 'ushanka',
    gear: 'bat',
    bulk: 2,
    scale: 1.25,
  },
  /** Хозяин моста: кепка, бита, широкий (bulk 1). */
  BOSS_BRIDGE: {
    palette: {
      face: '#c8a06a',
      headwear: '#2a1a1a',
      torso: '#4a2a2a',
      trim: '#c8a06a',
      legs: '#2a2028',
      arms: '#4a2a2a',
      hands: '#c8a06a',
      gear: '#8a6a50',
    },
    headwear: 'cap',
    gear: 'bat',
    bulk: 1,
    scale: 1.25,
  },
  /** Бергман: лысый, костюм с красным галстуком. */
  BOSS_BERGMAN: {
    palette: {
      face: '#c8a06a',
      headwear: '#c8a06a', // лысый: «волосы» в цвет кожи
      torso: '#2a2330',
      trim: '#c0392b', // галстук
      legs: '#1f1a26',
      arms: '#2a2330',
      hands: '#c8a06a',
      gear: '#8a6a50',
    },
    headwear: 'bare',
    gear: 'none',
    scale: 1.25,
  },
};

/** Бергман, фаза 2: снял пиджак — «рубашка» (тёмно-бордовая). */
export const BERGMAN_SHIRT_RIG: Rig = {
  ...BOSS_RIGS.BOSS_BERGMAN,
  palette: { ...BOSS_RIGS.BOSS_BERGMAN.palette, torso: '#5a2a3a', trim: '#8a6a50' },
};

/**
 * Отрисовка босса. Боссы стоят тяжело — idle без фазы ходьбы.
 * telegraph — замах (читается до удара), attacking — активный кадр.
 * phase === 2 у Бергмана переключает на риг «в рубашке».
 */
export function drawBossSprite(
  ctx: CanvasRenderingContext2D,
  type: BossType,
  x: number,
  y: number,
  facing: number,
  opts: { telegraph?: boolean; attacking?: boolean; flash?: string; phase?: number } = {},
): void {
  const pose = opts.telegraph ? 'telegraph' : opts.attacking ? 'attack' : 'idle';
  const rig = type === 'BOSS_BERGMAN' && opts.phase === 2 ? BERGMAN_SHIRT_RIG : BOSS_RIGS[type];
  const sheet = type === 'BOSS_BERGMAN' && opts.phase === 2 ? BOSS_BERGMAN_SHIRT_SHEET : BOSS_SHEETS[type];
  // Атлас спечён в 2× и уже содержит `rig.scale`, поэтому в мире — ровно 0.5.
  if (drawSprite(ctx, { sheetId: sheet.id, anim: pose, x, y, facing, scale: 0.5, tint: opts.flash })) return;
  drawRig(ctx, x, y, facing, rig, pose, 0, opts.flash);
}
