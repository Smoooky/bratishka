import type { PlatformAdapter } from '../platform/PlatformAdapter';
import { deserializeSave, serializeSave, type LoadResult, type SaveState } from './SaveState';

export const SAVE_KEY = 'bratishka.save';

/** Only the storage part of PlatformAdapter, so tests can pass a plain object. */
export type SaveBackend = Pick<PlatformAdapter, 'save' | 'load'>;

/**
 * Persists the run through the platform (localStorage on web, Tauri fs +
 * Steam Cloud on Steam). Failures are logged, never thrown into the game loop.
 */
export class SaveManager {
  constructor(private readonly backend: SaveBackend) {}

  async save(state: SaveState): Promise<boolean> {
    try {
      await this.backend.save(SAVE_KEY, serializeSave(state));
      return true;
    } catch (err) {
      console.error('[save] write failed', err);
      return false;
    }
  }

  /** Returns null when there is no save at all. */
  async load(): Promise<LoadResult | null> {
    let text: string | null;
    try {
      text = await this.backend.load(SAVE_KEY);
    } catch (err) {
      console.error('[save] read failed', err);
      return null;
    }
    if (text === null) return null;
    return deserializeSave(text);
  }
}
