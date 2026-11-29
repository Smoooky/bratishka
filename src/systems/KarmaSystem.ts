import type { Ending, SaveState } from '../contracts/save-state';

/** Пороги Кармы (docs/07 §8). */
export function karmaTier(karma: number): 'light' | 'neutral' | 'dark' {
  if (karma <= -20) return 'dark';
  if (karma >= 20) return 'light';
  return 'neutral';
}

/** Пассивный спад Розыска (docs/07 §9). */
export const HEAT_DECAY_MINUTES = 10;

/** Взятка по уровню Розыска (docs/07 §9): [0, heat1, heat2, heat3]. */
export const BRIBE_COST = [0, 5000, 12000, 25000] as const;

/**
 * Карма и Розыск (docs/02 §4.1–4.2): дельты применяются эффектами,
 * здесь — пассивный спад, взятка, DYNAMIC_BY_HEAT и выбор концовки.
 */
export class KarmaSystem {
  private minutesSinceViolation = 0;

  /** Любое нарушение сбрасывает отсчёт пассивного спада. */
  recordViolation(): void {
    this.minutesSinceViolation = 0;
  }

  /** Пассивный спад: −1 звезда за 10 игровых минут без нарушений. */
  tick(save: SaveState, dtMinutes: number): SaveState {
    this.minutesSinceViolation += dtMinutes;
    if (this.minutesSinceViolation >= HEAT_DECAY_MINUTES && save.policeHeat > 0) {
      this.minutesSinceViolation = 0;
      return { ...save, policeHeat: save.policeHeat - 1 };
    }
    return save;
  }

  static bribeCost(heat: number): number {
    return BRIBE_COST[Math.min(3, Math.max(0, heat))];
  }

  /** Взятка при задержании: −1 звезда (при 3 — −2), тратит деньги. */
  bribe(save: SaveState): SaveState {
    if (save.policeHeat === 0) return save;
    const cost = KarmaSystem.bribeCost(save.policeHeat);
    if (save.money < cost) return save; // нечем платить
    const reduce = save.policeHeat === 3 ? 2 : 1;
    return {
      ...save,
      money: save.money - cost,
      policeHeat: Math.max(0, save.policeHeat - reduce),
    };
  }
}

/** DYNAMIC_BY_HEAT: сколько ППС спавнить по Розыску (docs/07 §9). При 3 — штурм. */
export function dynamicSpawn(heat: number): number {
  if (heat <= 0) return 0;
  if (heat === 1) return 1;
  if (heat === 2) return 2;
  return 4;
}

/** Выбор концовки (docs/06 §6): тёмная при Карме ≤ −20 ИЛИ Розыске 3. */
export function resolveEnding(save: SaveState): Ending {
  if (save.karma <= -20 || save.policeHeat === 3) return 'dark';
  if (save.karma >= 20) return 'light';
  return 'neutral';
}

/** «Ярость» открыта после слома (docs/07 §2). */
export function isRageUnlocked(save: SaveState): boolean {
  return save.flags['unlock_rage'] === true;
}
