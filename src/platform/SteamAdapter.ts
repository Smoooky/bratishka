import type { PlatformAdapter } from './PlatformAdapter';
import { WebAdapter } from './WebAdapter';

/**
 * Tauri + Steamworks. Until the Tauri fs / Steamworks plugins are wired in
 * (04-tech-spec §6.1, §6.3), storage falls back to the WebView's localStorage.
 */
export class SteamAdapter implements PlatformAdapter {
  readonly name = 'steam' as const;
  private readonly fallback = new WebAdapter();

  save(key: string, data: string): Promise<void> {
    return this.fallback.save(key, data);
  }

  load(key: string): Promise<string | null> {
    return this.fallback.load(key);
  }

  vibrate(_intensity: 'light' | 'medium' | 'heavy'): void {}

  async unlockAchievement(id: string): Promise<void> {
    console.info(`[steam achievement pending] ${id}`);
  }
}
