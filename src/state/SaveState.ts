/**
 * SaveState: the player's whole run, carried between acts and autosaved at
 * every act start / checkpoint (04-tech-spec §3, §6.1).
 */

export const SAVE_VERSION = '1.0.0';

/** Act 0 clock: 22:25, frozen (no timer in the prologue). */
export const ACT0_TIME_MINUTES = 22 * 60 + 25;
/** Act I start: 22:35, countdown starts (02-game-design §5.6). */
export const ACT1_TIME_MINUTES = 22 * 60 + 35;
/** Midnight. */
export const MIDNIGHT_MINUTES = 24 * 60;

export const START_MONEY = 1500;
export const DEBT_TOTAL = 5_000_000;

export type VehicleType = 'scooter' | 'bike';

export interface Checkpoint {
  act: number;
  x: number;
}

export interface SaveState {
  version: string;
  currentAct: number;
  hp: number;
  stamina: number;
  /** Hidden 0..100 (02-game-design §2). */
  hunger: number;
  money: number;
  moneyCounterBroken: boolean;
  /** -100..100. */
  karma: number;
  /** Wanted level, 0..3 stars. */
  policeHeat: number;
  /** Minutes since 00:00 of Dec 31; may be fractional while the clock runs. */
  timeMinutes: number;
  vehicle: VehicleType | null;
  checkpoint: Checkpoint;
  inventory: string[];
  flags: Record<string, boolean>;
}

export const LIMITS = {
  hp: [0, 100],
  stamina: [0, 100],
  hunger: [0, 100],
  karma: [-100, 100],
  policeHeat: [0, 3],
} as const satisfies Record<string, readonly [number, number]>;

export function createNewSave(): SaveState {
  return {
    version: SAVE_VERSION,
    currentAct: 0,
    hp: 100,
    stamina: 100,
    hunger: 100,
    money: START_MONEY,
    moneyCounterBroken: false,
    karma: 0,
    policeHeat: 0,
    timeMinutes: ACT0_TIME_MINUTES,
    vehicle: null,
    checkpoint: { act: 0, x: 0 },
    inventory: ['FATHER_WATCH'],
    flags: {},
  };
}

export function cloneSave(state: SaveState): SaveState {
  return {
    ...state,
    checkpoint: { ...state.checkpoint },
    inventory: [...state.inventory],
    flags: { ...state.flags },
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Brings every numeric field back inside its legal range. Mutates and returns `state`. */
export function clampSave(state: SaveState): SaveState {
  state.hp = clamp(state.hp, ...LIMITS.hp);
  state.stamina = clamp(state.stamina, ...LIMITS.stamina);
  state.hunger = clamp(state.hunger, ...LIMITS.hunger);
  state.karma = clamp(Math.round(state.karma), ...LIMITS.karma);
  state.policeHeat = clamp(Math.round(state.policeHeat), ...LIMITS.policeHeat);
  state.money = Math.max(0, Math.round(state.money));
  return state;
}

export function hasFlag(state: SaveState, flag: string): boolean {
  return state.flags[flag] === true;
}

export function hasItem(state: SaveState, item: string): boolean {
  return state.inventory.includes(item);
}

/** True once the 00:00 countdown is running (Act I onwards). */
export function timerRunning(state: SaveState): boolean {
  return state.currentAct >= 1;
}

/** "23:05" style clock for the HUD. */
export function formatClock(timeMinutes: number): string {
  const total = Math.floor(timeMinutes) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "1 500 ₽" with Russian thin grouping. */
export function formatMoney(rub: number): string {
  return `${Math.round(rub).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;
}

// ---------------------------------------------------------------------------
// Serialisation and migration
// ---------------------------------------------------------------------------

export type LoadStatus = 'ok' | 'migrated' | 'reset';

export interface LoadResult {
  state: SaveState;
  status: LoadStatus;
  /** Russian message for the player when status is 'reset'. */
  warning?: string;
}

export function serializeSave(state: SaveState): string {
  return JSON.stringify(state);
}

const RESET_WARNING = 'Сохранение повреждено или устарело. Начинаем заново.';

function parseVersion(v: unknown): [number, number, number] | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/**
 * Reads a saved run. Same major version: missing fields are filled with
 * defaults ("migrated"). Different major, newer than us, or garbage: a fresh
 * run with a warning ("reset"), as 04-tech-spec §6.1 allows.
 */
export function deserializeSave(text: string): LoadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { state: createNewSave(), status: 'reset', warning: RESET_WARNING };
  }
  return migrateSave(raw);
}

export function migrateSave(raw: unknown): LoadResult {
  const current = parseVersion(SAVE_VERSION)!;
  if (!isRecord(raw)) return { state: createNewSave(), status: 'reset', warning: RESET_WARNING };
  const version = parseVersion(raw.version);
  if (!version || version[0] !== current[0] || compareVersions(version, current) > 0) {
    return { state: createNewSave(), status: 'reset', warning: RESET_WARNING };
  }

  const d = createNewSave();
  let filled = false;
  const pick = <T>(key: keyof SaveState, value: T | undefined, fallback: T): T => {
    if (value === undefined) {
      filled = true;
      return fallback;
    }
    if (!(key in raw)) filled = true;
    return value;
  };

  const checkpointRaw = isRecord(raw.checkpoint) ? raw.checkpoint : undefined;
  const vehicle = raw.vehicle === 'scooter' || raw.vehicle === 'bike' ? raw.vehicle : null;
  const inventory = Array.isArray(raw.inventory) ? raw.inventory.filter((i): i is string => typeof i === 'string') : undefined;
  const flags: Record<string, boolean> | undefined = isRecord(raw.flags)
    ? Object.fromEntries(Object.entries(raw.flags).filter(([, v]) => typeof v === 'boolean') as [string, boolean][])
    : undefined;

  const state: SaveState = {
    version: SAVE_VERSION,
    currentAct: Math.max(0, Math.floor(num(raw.currentAct, d.currentAct))),
    hp: num(raw.hp, d.hp),
    stamina: num(raw.stamina, d.stamina),
    hunger: num(raw.hunger, d.hunger),
    money: num(raw.money, d.money),
    moneyCounterBroken: typeof raw.moneyCounterBroken === 'boolean' ? raw.moneyCounterBroken : d.moneyCounterBroken,
    karma: num(raw.karma, d.karma),
    policeHeat: num(raw.policeHeat, d.policeHeat),
    timeMinutes: num(raw.timeMinutes, d.timeMinutes),
    vehicle: pick('vehicle', vehicle, d.vehicle),
    checkpoint: checkpointRaw
      ? { act: Math.max(0, Math.floor(num(checkpointRaw.act, d.checkpoint.act))), x: num(checkpointRaw.x, 0) }
      : pick('checkpoint', undefined, d.checkpoint),
    inventory: pick('inventory', inventory, d.inventory),
    flags: pick('flags', flags, d.flags),
  };
  for (const key of ['currentAct', 'hp', 'stamina', 'hunger', 'money', 'moneyCounterBroken', 'karma', 'policeHeat', 'timeMinutes'] as const) {
    if (!(key in raw)) filled = true;
  }
  clampSave(state);

  const versionChanged = compareVersions(version, current) !== 0;
  return { state, status: filled || versionChanged ? 'migrated' : 'ok' };
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < 3; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
