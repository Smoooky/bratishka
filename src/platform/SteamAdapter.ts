import { SaveStateSchema, type SaveState } from '../contracts/save-state';
import type { PlatformAdapter } from './PlatformAdapter';

const KEY = 'bratishka_save_v1';

/**
 * Steam (Tauri + Steamworks) — заглушка до пост-13.12 (T6-08).
 * Сейчас повторяет localStorage; после подключения tauri-plugin-steamworks
 * заменит save/load на Tauri fs + Steam Cloud, а unlockAchievement — на вызов плагина.
 */
export class SteamAdapter implements PlatformAdapter {
  constructor(private readonly storage: Storage) {}

  isSteam(): boolean {
    return true;
  }

  async save(state: SaveState): Promise<void> {
    this.storage.setItem(KEY, JSON.stringify(state));
  }

  async load(): Promise<SaveState | null> {
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      const result = SaveStateSchema.safeParse(parsed);
      return result.success ? result.data : null;
    } catch {
      return null;
    }
  }

  async clear(): Promise<void> {
    this.storage.removeItem(KEY);
  }

  async unlockAchievement(_id: string): Promise<void> {
    // TODO(Steam): tauri-plugin-steamworks.unlockAchievement(id)
  }
}
