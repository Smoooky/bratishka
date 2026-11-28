import { SaveStateSchema, type SaveState } from '../contracts/save-state';
import type { PlatformAdapter } from './PlatformAdapter';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'bratishka_save_v1';

/** Web: localStorage (itch.io / demo). */
export class WebAdapter implements PlatformAdapter {
  constructor(private readonly storage: StorageLike) {}

  isSteam(): boolean {
    return false;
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
    // На web ачивок нет.
  }
}
