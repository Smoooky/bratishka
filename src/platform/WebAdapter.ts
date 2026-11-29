import type { PlatformAdapter } from './PlatformAdapter';

const PREFIX = 'bratishka:';

/** Browser dev/fallback: localStorage, gamepad rumble if available. */
export class WebAdapter implements PlatformAdapter {
  readonly name = 'web' as const;

  async save(key: string, data: string): Promise<void> {
    localStorage.setItem(PREFIX + key, data);
  }

  async load(key: string): Promise<string | null> {
    return localStorage.getItem(PREFIX + key);
  }

  vibrate(_intensity: 'light' | 'medium' | 'heavy'): void {
    // No-op on web for now; gamepad rumble lands with InputManager.
  }

  async unlockAchievement(id: string): Promise<void> {
    console.info(`[achievement] ${id}`);
  }
}
