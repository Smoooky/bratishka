/** Platform services (04-tech-spec §2). Steam is the first release target. */
export interface PlatformAdapter {
  readonly name: 'web' | 'steam';
  save(key: string, data: string): Promise<void>;
  load(key: string): Promise<string | null>;
  vibrate(intensity: 'light' | 'medium' | 'heavy'): void;
  unlockAchievement(id: string): Promise<void>;
}
