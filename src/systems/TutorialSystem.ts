/**
 * Act 0 tutorial hints (02-game-design §8.1, 04-tech-spec §6.10 TutorialHint).
 *
 * A non-blocking hint line over Play. A hint goes away after the first
 * successful matching action, or after a timeout. Hints can be switched off
 * in settings.
 */

import { actionLabel, type Action, type InputDevice } from '../core/InputManager';
import type { Hint } from '../data/schema/ActConfig';

export type TutorialEvent = 'moved' | 'interacted' | 'hitLanded' | 'waveCleared' | 'rideToggled';

const DISMISS_ON: Record<string, TutorialEvent[]> = {
  move: ['moved'],
  interact: ['interacted'],
  combat: ['waveCleared'],
  transport: ['rideToggled'],
};

const DEFAULT_TICKS = 8 * 60;

export interface ActiveHint {
  id: string;
  text: string;
}

export class TutorialSystem {
  enabled = true;
  private current: { id: string; template: string; ticksLeft: number } | null = null;
  private readonly seen = new Set<string>();

  constructor(private readonly hints: readonly Hint[]) {}

  show(id: string): void {
    if (!this.enabled || this.seen.has(id)) return;
    const hint = this.hints.find((h) => h.id === id);
    if (!hint) return;
    this.seen.add(id);
    this.current = { id, template: hint.text, ticksLeft: DEFAULT_TICKS };
  }

  notify(event: TutorialEvent): void {
    if (this.current && DISMISS_ON[this.current.id]?.includes(event)) this.current = null;
  }

  tick(): void {
    if (this.current && --this.current.ticksLeft <= 0) this.current = null;
  }

  /** The visible hint with button names for the device in use. */
  active(device: InputDevice): ActiveHint | null {
    if (!this.current) return null;
    return { id: this.current.id, text: formatHint(this.current.template, device) };
  }
}

/** Replaces `{action}` placeholders; `{move}` becomes WASD or the stick. */
export function formatHint(template: string, device: InputDevice): string {
  return template.replace(/\{([a-z]+)\}/g, (_, name: string) => {
    if (name === 'move') return device === 'gamepad' ? 'Стик' : 'WASD';
    return actionLabel(name as Action, device);
  });
}
