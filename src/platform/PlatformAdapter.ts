import type { SaveState } from '../contracts/save-state';

/** Адаптер платформы (docs/09 §3): сейвы и ачивки. */
export interface PlatformAdapter {
  isSteam(): boolean;
  save(state: SaveState): Promise<void>;
  load(): Promise<SaveState | null>;
  clear(): Promise<void>;
  unlockAchievement(id: string): Promise<void>;
}
