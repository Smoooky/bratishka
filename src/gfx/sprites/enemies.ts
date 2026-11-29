/** Риги 7 архетипов врагов: уникальный силуэт/палитра каждого (docs/07 §4). */
import { drawSprite } from '../atlas';
import { drawRig, type PoseName, type Rig } from './rig';
import { ENEMY_SHEETS } from './sheets';
import type { EnemyType } from '../../entities/enemyDefs';

/**
 * Палитры ночные, приглушённые (как COURIER_RIG): руки/ноги темнее торса,
 * кисти '#c8a06a' (у PPS — тёмные перчатки). Торс каждого архетипа уникален.
 */
export const ENEMY_RIGS: Record<EnemyType, Rig> = {
  // Гопник: бордовый спортивный костюм, кепка.
  GOPNIK: {
    palette: {
      face: '#3a2a20',
      headwear: '#1a1f2e',
      torso: '#5c2f2f',
      trim: '#b8b8b8',
      legs: '#3a1f1f',
      arms: '#4a2626',
      hands: '#c8a06a',
      gear: '#6a6a6a',
    },
    headwear: 'cap',
    gear: 'none',
  },
  // Пьяный: фиолетовая телогрейка, ушанка, бутылка в руке.
  DRUNK: {
    palette: {
      face: '#4a3028',
      headwear: '#2e2233',
      torso: '#45324d',
      trim: '#7a6a4a',
      legs: '#2e2233',
      arms: '#38283f',
      hands: '#c8a06a',
      gear: '#4a6a4a',
    },
    headwear: 'ushanka',
    gear: 'bottle',
  },
  // Карманник: синяя куртка, капюшон, без оружия (уворачивается).
  PICKPOCKET: {
    palette: {
      face: '#3a2a20',
      headwear: '#1c2636',
      torso: '#2c3a52',
      trim: '#6a7a8a',
      legs: '#1c2636',
      arms: '#24304a',
      hands: '#c8a06a',
      gear: '#5a5a6a',
    },
    headwear: 'hood',
    gear: 'none',
  },
  // Коллектор: коричневая кожанка, кепка.
  COLLECTOR: {
    palette: {
      face: '#3a2a20',
      headwear: '#201915',
      torso: '#3a2f2a',
      trim: '#8a7a5a',
      legs: '#241d18',
      arms: '#2e2620',
      hands: '#c8a06a',
      gear: '#6a5a4a',
    },
    headwear: 'cap',
    gear: 'none',
  },
  // ППСник: синяя форма, шлем, щит, тёмные перчатки.
  PPS: {
    palette: {
      face: '#3a2a20',
      headwear: '#1e2540',
      torso: '#2f3a6b',
      trim: '#8a94b8',
      legs: '#232a4a',
      arms: '#28315a',
      hands: '#1a1f30',
      gear: '#3d4a80',
    },
    headwear: 'helmet',
    gear: 'shield',
  },
  // Охранник клуба: тёмный костюм, без головного убора, бита.
  CLUB_GUARD: {
    palette: {
      face: '#3a2a20',
      headwear: '#14141c',
      torso: '#2a2a3a',
      trim: '#7a2a2a',
      legs: '#1c1c28',
      arms: '#22222f',
      hands: '#c8a06a',
      gear: '#8a6a3a',
    },
    headwear: 'bare',
    gear: 'bat',
  },
  // Бригадир: тяжёлый (bulk 2), оливковое пальто, ушанка, бита, золотая цепь.
  BRIGADIER: {
    palette: {
      face: '#3a2a20',
      headwear: '#2a2114',
      torso: '#4a3b22',
      trim: '#c8a02a',
      legs: '#33291a',
      arms: '#3d301c',
      hands: '#c8a06a',
      gear: '#7a5a2a',
    },
    headwear: 'ushanka',
    gear: 'bat',
    bulk: 2,
  },
};

/** Опции состояния врага для выбора позы. */
export interface EnemySpriteOpts {
  knockedDown?: boolean;
  hitstun?: boolean;
  /** Промежуточная фаза падения (100 мс) перед 'knockdown'. */
  falling?: boolean;
  telegraph?: boolean;
  attacking?: boolean;
  flash?: string;
}

/**
 * Отрисовка врага по типу. Поза по приоритету:
 * knockedDown → falling('hurt') → hitstun → telegraph → attacking → walk (phase из step).
 */
export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  type: EnemyType,
  x: number,
  y: number,
  facing: number,
  step: number,
  opts: EnemySpriteOpts = {},
): void {
  const rig = ENEMY_RIGS[type];
  let pose: PoseName = 'walk';
  if (opts.knockedDown) pose = 'knockdown';
  else if (opts.falling) pose = 'hurt';
  else if (opts.hitstun) pose = 'hitstun';
  else if (opts.telegraph) pose = 'telegraph';
  else if (opts.attacking) pose = 'attack';
  const phase = (step * 0.4) % 1;
  // Атлас спечён в 2× и уже содержит `rig.scale`, поэтому в мире — ровно 0.5.
  const drawn = drawSprite(ctx, { sheetId: ENEMY_SHEETS[type].id, anim: pose, x, y, time: step, facing, scale: 0.5, tint: opts.flash });
  if (!drawn) drawRig(ctx, x, y, facing, rig, pose, phase, opts.flash);
}
