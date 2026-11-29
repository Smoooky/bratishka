import type { InputManager } from '../core/InputManager';
import type { StateMachine } from '../core/StateMachine';
import type { Content } from '../data/content';
import type { PlatformAdapter } from '../platform/PlatformAdapter';
import type { SaveManager } from '../state/SaveManager';

export type Ctx = CanvasRenderingContext2D;
export type Machine = StateMachine<Ctx>;

export interface Settings {
  hints: boolean;
  screenShake: boolean;
}

/** Everything screens share. One instance per running game. */
export interface Services {
  readonly input: InputManager;
  readonly saves: SaveManager;
  readonly content: Content;
  readonly platform: PlatformAdapter;
  readonly settings: Settings;
  /** Sound hook; audio comes with the art/audio pass (03 §5). */
  sfx(name: string): void;
}
