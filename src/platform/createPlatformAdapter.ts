import type { PlatformAdapter } from './PlatformAdapter';
import { SteamAdapter } from './SteamAdapter';
import { WebAdapter } from './WebAdapter';

export function createPlatformAdapter(): PlatformAdapter {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  return isTauri ? new SteamAdapter() : new WebAdapter();
}
