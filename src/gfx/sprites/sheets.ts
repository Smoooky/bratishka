/** Спецификации PNG-атласов персонажей (fallback — процедурный Rig). */
import { loadSheet, type AnimDef, type SpriteSheetSpec } from '../atlas';
import type { PoseName } from './rig';

/**
 * Hi-Bit: кадр 64×96 в 2× плотности от логической сетки 32×48.
 * Ступни — в точке (32, 88); в мире рисуется со `scale: 0.5`, поэтому
 * габариты и origin совпадают с `drawRig` 1-в-1. Атлас: 4×64 × 17×96 = 256×1632.
 */
const FRAME_W = 64;
const FRAME_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;

/** Порядок строк атласа: каждая поза `PoseName` — отдельная строка. */
const POSE_ROWS: readonly PoseName[] = [
  'idle',
  'walk',
  'talk',
  'jab',
  'straight',
  'lowkick',
  'swing',
  'jump',
  'jumpkick',
  'hurt',
  'dodge',
  'dead',
  'telegraph',
  'attack',
  'hitstun',
  'knockdown',
  'run',
];

const LOOPING: ReadonlySet<PoseName> = new Set<PoseName>(['idle', 'walk', 'run', 'talk']);

function humanoidAnims(): Record<string, AnimDef> {
  const anims: Record<string, AnimDef> = {};
  POSE_ROWS.forEach((pose, row) => {
    const frames = pose === 'walk' || pose === 'run' ? 4 : pose === 'idle' || pose === 'talk' ? 2 : 1;
    const fps =
      pose === 'idle' ? 0.4 : pose === 'talk' ? 0.7 : pose === 'walk' ? 1.0 : pose === 'run' ? 1.5 : 8;
    anims[pose] = { row, frames, fps, loop: LOOPING.has(pose) };
  });
  return anims;
}

function humanoidSheet(id: string): SpriteSheetSpec {
  return { id, frameW: FRAME_W, frameH: FRAME_H, anchorX: ANCHOR_X, anchorY: ANCHOR_Y, anims: humanoidAnims() };
}

export const COURIER_SHEET = humanoidSheet('courier');
export const TIMUR_SHEET = humanoidSheet('timur');
export const CIVILIAN_SHEETS: readonly SpriteSheetSpec[] = [0, 1, 2].map((i) => humanoidSheet(`civilian_${i}`));

export const ENEMY_SHEETS: Record<string, SpriteSheetSpec> = {
  GOPNIK: humanoidSheet('enemy_gopnik'),
  DRUNK: humanoidSheet('enemy_drunk'),
  PICKPOCKET: humanoidSheet('enemy_pickpocket'),
  COLLECTOR: humanoidSheet('enemy_collector'),
  PPS: humanoidSheet('enemy_pps'),
  CLUB_GUARD: humanoidSheet('enemy_club_guard'),
  BRIGADIER: humanoidSheet('enemy_brigadier'),
};

// После объявления ENEMY_SHEETS добавь 2 строчки — тяжелая заплетающаяся поступь пьяницы:
ENEMY_SHEETS.DRUNK!.anims.walk!.fps = 0.65;
ENEMY_SHEETS.DRUNK!.anims.idle!.fps = 0.35;


export const BOSS_SHEETS: Record<string, SpriteSheetSpec> = {
  BOSS_COLLECTOR: humanoidSheet('boss_collector'),
  BOSS_TORPEDA: humanoidSheet('boss_torpeda'),
  BOSS_BODYGUARD: humanoidSheet('boss_bodyguard'),
  BOSS_COMMANDER: humanoidSheet('boss_commander'),
  BOSS_BRIDGE: humanoidSheet('boss_bridge'),
  BOSS_BERGMAN: humanoidSheet('boss_bergman'),
};

/** Вторая фаза Бергмана (снял пиджак) — отдельный лист. */
export const BOSS_BERGMAN_SHIRT_SHEET = humanoidSheet('boss_bergman_shirt');

/** Все известные листы — для мягкого предзагрузчика. */
export const CHARACTER_SHEETS: readonly SpriteSheetSpec[] = [
  COURIER_SHEET,
  TIMUR_SHEET,
  ...CIVILIAN_SHEETS,
  ...Object.values(ENEMY_SHEETS),
  ...Object.values(BOSS_SHEETS),
  BOSS_BERGMAN_SHIRT_SHEET,
];

/**
 * Листы, которые реально лежат в `public/assets/sprites/`. Пусто по умолчанию:
 * грузим только то, что явно включили, чтобы браузер не сыпал 404.
 */
export const ACTIVE_SHEET_IDS = new Set<string>([
  'courier',
  'enemy_gopnik',
  'enemy_drunk',
  'enemy_pickpocket',
  'enemy_collector',
  'enemy_pps',
  'enemy_club_guard',
  'enemy_brigadier',
]);

/** Включить листы в предзагрузку (id из `CHARACTER_SHEETS`). */
export function activateSheets(...ids: readonly string[]): void {
  for (const id of ids) ACTIVE_SHEET_IDS.add(id);
}

/** Попытаться загрузить активные атласы; отсутствующие PNG просто оставляют Rig. */
export function preloadCharacterSheets(): void {
  for (const spec of CHARACTER_SHEETS) {
    if (!ACTIVE_SHEET_IDS.has(spec.id)) continue;
    void loadSheet(spec).catch(() => undefined);
  }
}
