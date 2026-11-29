/** Статы врагов (docs/07 §4). */

export type EnemyType =
  | 'GOPNIK'
  | 'DRUNK'
  | 'PICKPOCKET'
  | 'COLLECTOR'
  | 'PPS'
  | 'CLUB_GUARD'
  | 'BRIGADIER';

export interface EnemyDef {
  hp: number;
  damage: number;
  /** px/кадр @60fps (docs/07 §4). */
  speed: number;
  /** Пауза между атаками, сек. */
  cooldown: number;
  dropMin: number;
  dropMax: number;
}

export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  GOPNIK: { hp: 35, damage: 8, speed: 1.0, cooldown: 1.0, dropMin: 1000, dropMax: 2000 },
  // пьяный в тяжёлом тулупе идёт грузно: ~0.63 от обычного гопника
  DRUNK: { hp: 30, damage: 6, speed: 0.63, cooldown: 1.2, dropMin: 500, dropMax: 1500 },
  PICKPOCKET: { hp: 20, damage: 0, speed: 1.4, cooldown: 1.0, dropMin: 1000, dropMax: 3000 },
  COLLECTOR: { hp: 55, damage: 12, speed: 1.0, cooldown: 1.2, dropMin: 2000, dropMax: 4000 },
  PPS: { hp: 90, damage: 18, speed: 1.2, cooldown: 1.3, dropMin: 0, dropMax: 0 },
  CLUB_GUARD: { hp: 80, damage: 16, speed: 1.2, cooldown: 1.1, dropMin: 0, dropMax: 0 },
  BRIGADIER: { hp: 100, damage: 18, speed: 1.1, cooldown: 1.2, dropMin: 0, dropMax: 0 },
};

/** Типы спавна боссов в ActConfig (docs/10 T5). */
export const BOSS_TYPES = [
  'BOSS_COLLECTOR',
  'BOSS_TORPEDA',
  'BOSS_BODYGUARD',
  'BOSS_COMMANDER',
  'BOSS_BRIDGE',
  'BOSS_BERGMAN',
] as const;
export type BossType = (typeof BOSS_TYPES)[number];
