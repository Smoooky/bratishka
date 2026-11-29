/** Спецификации PNG-атласов персонажей (fallback — процедурный Rig). */
import { loadSheet, type AnimDef, type SpriteSheetSpec } from '../atlas';
import type { PoseName } from './rig';

/** Кадр 32×48, ступни — в точке (16, 44); совпадает с origin `drawRig`. */
const FRAME_W = 32;
const FRAME_H = 48;
const ANCHOR_X = 16;
const ANCHOR_Y = 44;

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
];

const LOOPING: ReadonlySet<PoseName> = new Set<PoseName>(['idle', 'walk', 'talk']);

function humanoidAnims(): Record<string, AnimDef> {
  const anims: Record<string, AnimDef> = {};
  POSE_ROWS.forEach((pose, row) => {
    const frames = pose === 'walk' ? 4 : pose === 'idle' || pose === 'talk' ? 2 : 1;
    anims[pose] = { row, frames, fps: 8, loop: LOOPING.has(pose) };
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

/** Попытаться загрузить все атласы; отсутствующие PNG просто оставляют Rig. */
export function preloadCharacterSheets(): void {
  for (const spec of CHARACTER_SHEETS) {
    void loadSheet(spec).catch(() => undefined);
  }
}
