/**
 * Dialog/quest effects (05-dialogues §1 `effects`). Applied atomically: every
 * field is validated up front, then the whole bundle lands on the state at once.
 */

import { clamp, LIMITS, timerRunning, type SaveState, type VehicleType } from '../state/SaveState';
import type { KarmaSystem } from '../systems/KarmaSystem';

export interface Effects {
  money?: number;
  karma?: number;
  heat?: number;
  hp?: number;
  hunger?: number;
  stamina?: number;
  /** Absolute clock value in minutes (e.g. 1355 = 22:35). */
  timeMinutes?: number;
  /**
   * Change to the time left before 00:00, in game minutes. Negative = the deed
   * costs time, so the clock moves forward. Ignored while there is no timer (Act 0).
   */
  timeDelta?: number;
  vehicle?: VehicleType | null;
  flags?: string[];
  give?: string[];
  take?: string[];
}

const NUMBER_KEYS = ['money', 'karma', 'heat', 'hp', 'hunger', 'stamina', 'timeMinutes', 'timeDelta'] as const;
const LIST_KEYS = ['flags', 'give', 'take'] as const;
const ALL_KEYS = new Set<string>([...NUMBER_KEYS, ...LIST_KEYS, 'vehicle']);

/** Returns problems found in a raw effects object (empty = valid). */
export function validateEffects(raw: unknown, where: string): string[] {
  if (raw === null || raw === undefined) return [];
  if (typeof raw !== 'object' || Array.isArray(raw)) return [`${where}: effects должен быть объектом`];
  const errors: string[] = [];
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALL_KEYS.has(key)) errors.push(`${where}: неизвестный эффект "${key}"`);
  }
  for (const key of NUMBER_KEYS) {
    if (key in obj && (typeof obj[key] !== 'number' || !Number.isFinite(obj[key]))) {
      errors.push(`${where}: "${key}" должен быть числом`);
    }
  }
  for (const key of LIST_KEYS) {
    const v = obj[key];
    if (key in obj && !(Array.isArray(v) && v.every((s) => typeof s === 'string'))) {
      errors.push(`${where}: "${key}" должен быть массивом строк`);
    }
  }
  if ('vehicle' in obj && !(obj.vehicle === null || obj.vehicle === 'scooter' || obj.vehicle === 'bike')) {
    errors.push(`${where}: "vehicle" должен быть "scooter", "bike" или null`);
  }
  return errors;
}

export interface EffectReport {
  moneyDelta: number;
  given: string[];
  taken: string[];
}

/** Mutates `state`. Karma and heat go through KarmaSystem so good deeds cool the heat. */
export function applyEffects(state: SaveState, effects: Effects | null | undefined, karma: KarmaSystem): EffectReport {
  const report: EffectReport = { moneyDelta: 0, given: [], taken: [] };
  if (!effects) return report;

  if (effects.money) {
    const before = state.money;
    state.money = Math.max(0, state.money + effects.money);
    report.moneyDelta = state.money - before;
  }
  if (effects.karma || effects.heat) karma.applyDeed(state, effects.karma ?? 0, effects.heat ?? 0);
  if (effects.hp) state.hp = clamp(state.hp + effects.hp, ...LIMITS.hp);
  if (effects.hunger) state.hunger = clamp(state.hunger + effects.hunger, ...LIMITS.hunger);
  if (effects.stamina) state.stamina = clamp(state.stamina + effects.stamina, ...LIMITS.stamina);
  if (effects.timeMinutes !== undefined) state.timeMinutes = effects.timeMinutes;
  if (effects.timeDelta && timerRunning(state)) state.timeMinutes -= effects.timeDelta;
  if (effects.vehicle !== undefined) state.vehicle = effects.vehicle;
  for (const flag of effects.flags ?? []) state.flags[flag] = true;
  for (const item of effects.give ?? []) {
    state.inventory.push(item);
    report.given.push(item);
  }
  for (const item of effects.take ?? []) {
    const i = state.inventory.indexOf(item);
    if (i >= 0) {
      state.inventory.splice(i, 1);
      report.taken.push(item);
    }
  }
  return report;
}
