/** Сохранения (docs/04 §6.1, docs/06 §2.4): localStorage + валидация + миграция + чекпоинты. */

import {
  createDefaultSaveState,
  SaveStateSchema,
  SAVE_VERSION,
  type SaveState,
} from '../contracts/save-state';

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class SaveSystem {
  private readonly key = 'bratishka_save_v1';
  private readonly migrate: (save: SaveState) => SaveState;

  constructor(
    private readonly storage: SaveStorage,
    migrate?: (save: SaveState) => SaveState,
  ) {
    this.migrate = migrate ?? ((s) => s);
  }

  save(state: SaveState): boolean {
    try {
      this.storage.setItem(this.key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  load(): SaveState | null {
    const raw = this.storage.getItem(this.key);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      const result = SaveStateSchema.safeParse(parsed);
      if (!result.success) {
        console.warn('Битый сейв — игнорируем', result.error.issues);
        return null;
      }
      return this.migrate(result.data);
    } catch {
      return null;
    }
  }

  clear(): void {
    this.storage.removeItem(this.key);
  }

  /** Снимок для чекпоинта (глубокая копия). */
  snapshot(state: SaveState): SaveState {
    return structuredClone(state);
  }
}

export { createDefaultSaveState, SAVE_VERSION };
export type { SaveState };
