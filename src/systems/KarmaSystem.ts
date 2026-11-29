/**
 * Karma and wanted level (02-game-design §4.1, §4.2).
 *
 * - Karma -100..100, never shown as a number.
 * - Heat (wanted) 0..3 stars. Good deeds (+karma) remove one star at once.
 * - Passive decay: -1 star per 10 game minutes without a new offence. The
 *   counter only runs during gameplay ticks (not in dialogs, pause or cutscenes),
 *   and is reset by any new offence.
 */

import { TICKS_PER_GAME_MINUTE } from '../core/GameLoop';
import { clamp, LIMITS, type SaveState } from '../state/SaveState';

export const HEAT_DECAY_GAME_MINUTES = 10;
export const HEAT_DECAY_TICKS = HEAT_DECAY_GAME_MINUTES * TICKS_PER_GAME_MINUTE;

/** Karma thresholds used by branches and endings. */
export const KARMA_GOOD = 20;
export const KARMA_DARK = -20;

export type KarmaPolarity = 'good' | 'neutral' | 'dark';

export function karmaPolarity(karma: number): KarmaPolarity {
  if (karma >= KARMA_GOOD) return 'good';
  if (karma <= KARMA_DARK) return 'dark';
  return 'neutral';
}

export class KarmaSystem {
  private calmTicks = 0;

  /**
   * Applies a karma and heat change as one deed. Mutates `state`.
   * A deed that raises heat resets the passive decay clock.
   * A deed with +karma and no heat of its own counts as a good deed and removes one star.
   */
  applyDeed(state: SaveState, karmaDelta: number, heatDelta: number): void {
    state.karma = clamp(state.karma + karmaDelta, ...LIMITS.karma);
    if (heatDelta > 0) {
      state.policeHeat = clamp(state.policeHeat + heatDelta, ...LIMITS.policeHeat);
      this.calmTicks = 0;
    } else if (heatDelta < 0) {
      state.policeHeat = clamp(state.policeHeat + heatDelta, ...LIMITS.policeHeat);
    } else if (karmaDelta > 0 && state.policeHeat >= 1) {
      state.policeHeat -= 1;
      this.calmTicks = 0;
    }
  }

  /** Call once per gameplay tick (not while a dialog, pause or cutscene is up). */
  tick(state: SaveState): void {
    if (state.policeHeat <= 0) {
      this.calmTicks = 0;
      return;
    }
    this.calmTicks++;
    if (this.calmTicks >= HEAT_DECAY_TICKS) {
      state.policeHeat -= 1;
      this.calmTicks = 0;
    }
  }

  reset(): void {
    this.calmTicks = 0;
  }
}
