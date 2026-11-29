/**
 * Unified keyboard + gamepad input (04-tech-spec §2, 02-game-design §1).
 *
 * Game code never sees raw keys: it asks for actions. Call `poll()` exactly once
 * at the start of each fixed tick; `pressed()` / `released()` are edges relative
 * to the previous tick. A key tapped and released between two ticks still counts
 * as one press, so quick taps are never lost on high refresh rates.
 *
 * Touch is out of scope for the first release (U-03).
 */

export type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'punch'
  | 'box'
  | 'jump'
  | 'interact'
  | 'sprint'
  | 'pause'
  | 'confirm'
  | 'back';

export const ALL_ACTIONS: readonly Action[] = [
  'left', 'right', 'up', 'down', 'punch', 'box', 'jump', 'interact', 'sprint', 'pause', 'confirm', 'back',
];

export type InputDevice = 'keyboard' | 'gamepad';

/** KeyboardEvent.code values per action. Sprint has no key in the docs yet: Shift is a proposal. */
export type KeyBindings = Record<Action, readonly string[]>;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  punch: ['KeyZ', 'KeyJ'],
  box: ['KeyX', 'KeyK'],
  jump: ['Space', 'KeyL'],
  interact: ['KeyE', 'Enter'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'KeyE', 'Space', 'KeyZ'],
  back: ['Escape', 'Backspace'],
};

/**
 * Standard Gamepad mapping indices (XInput layout):
 * 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 12-15 D-pad up/down/left/right.
 */
export type PadBindings = Record<Action, readonly number[]>;

export const DEFAULT_PAD_BINDINGS: PadBindings = {
  left: [14],
  right: [15],
  up: [12],
  down: [13],
  punch: [2],
  box: [3],
  jump: [0],
  interact: [1],
  sprint: [5, 7],
  pause: [9],
  confirm: [0],
  back: [1],
};

const STICK_DEADZONE = 0.35;
const TRIGGER_THRESHOLD = 0.5;

/** Minimal surface of `window` we need; lets tests pass a fake. */
export interface KeyEventSource {
  addEventListener(type: 'keydown' | 'keyup' | 'blur', listener: (e: Event) => void): void;
  removeEventListener(type: 'keydown' | 'keyup' | 'blur', listener: (e: Event) => void): void;
}

/** Minimal Gamepad shape (subset of the DOM Gamepad). */
export interface PadLike {
  readonly connected: boolean;
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  readonly axes: readonly number[];
}

export type GamepadSource = () => readonly (PadLike | null)[];

interface KeyLike {
  code: string;
  repeat?: boolean;
  preventDefault?: () => void;
}

export class InputManager {
  private keyBindings: KeyBindings;
  private padBindings: PadBindings;

  private readonly downCodes = new Set<string>();
  /** Codes that went down since the last poll (survive a release before the poll). */
  private readonly tappedCodes = new Set<string>();

  private held = new Set<Action>();
  private prevHeld = new Set<Action>();
  private justPressed = new Set<Action>();
  private moveX = 0;
  private moveY = 0;
  private device: InputDevice = 'keyboard';

  private readonly boundCodes = new Set<string>();

  constructor(
    private readonly keySource: KeyEventSource | null,
    private readonly gamepads: GamepadSource | null,
    keyBindings: KeyBindings = DEFAULT_KEY_BINDINGS,
    padBindings: PadBindings = DEFAULT_PAD_BINDINGS,
  ) {
    this.keyBindings = keyBindings;
    this.padBindings = padBindings;
    this.rebuildBoundCodes();
    if (keySource) {
      keySource.addEventListener('keydown', this.onKeyDown);
      keySource.addEventListener('keyup', this.onKeyUp);
      keySource.addEventListener('blur', this.onBlur);
    }
  }

  /** Creates a manager wired to the browser window and Gamepad API. */
  static forBrowser(): InputManager {
    const pads: GamepadSource | null =
      typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
        ? () => navigator.getGamepads()
        : null;
    return new InputManager(window, pads);
  }

  dispose(): void {
    if (!this.keySource) return;
    this.keySource.removeEventListener('keydown', this.onKeyDown);
    this.keySource.removeEventListener('keyup', this.onKeyUp);
    this.keySource.removeEventListener('blur', this.onBlur);
  }

  setKeyBindings(bindings: KeyBindings): void {
    this.keyBindings = bindings;
    this.rebuildBoundCodes();
  }

  setPadBindings(bindings: PadBindings): void {
    this.padBindings = bindings;
  }

  /** Samples all devices. Call once per tick, before any game logic reads input. */
  poll(): void {
    const next = new Set<Action>();
    let keyboardActive = false;
    let padActive = false;

    for (const action of ALL_ACTIONS) {
      for (const code of this.keyBindings[action]) {
        if (this.downCodes.has(code) || this.tappedCodes.has(code)) {
          next.add(action);
          keyboardActive = true;
        }
      }
    }

    let axisX = 0;
    let axisY = 0;
    const pads = this.gamepads ? this.gamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      for (const action of ALL_ACTIONS) {
        for (const index of this.padBindings[action]) {
          const button = pad.buttons[index];
          if (button && (button.pressed || button.value > TRIGGER_THRESHOLD)) {
            next.add(action);
            padActive = true;
          }
        }
      }
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.hypot(ax, ay) > STICK_DEADZONE) {
        axisX = ax;
        axisY = ay;
        padActive = true;
      }
    }

    // Digital directions (keys, D-pad) win over the analog stick.
    let mx = (next.has('right') ? 1 : 0) - (next.has('left') ? 1 : 0);
    let my = (next.has('down') ? 1 : 0) - (next.has('up') ? 1 : 0);
    if (mx === 0 && my === 0 && (axisX !== 0 || axisY !== 0)) {
      mx = Math.abs(axisX) > STICK_DEADZONE ? Math.sign(axisX) : 0;
      my = Math.abs(axisY) > STICK_DEADZONE ? Math.sign(axisY) : 0;
      if (mx > 0) next.add('right');
      if (mx < 0) next.add('left');
      if (my > 0) next.add('down');
      if (my < 0) next.add('up');
    }

    this.prevHeld = this.held;
    this.held = next;
    this.justPressed = new Set([...next].filter((a) => !this.prevHeld.has(a)));
    // A tap that was released before this poll was counted as a press; now forget it.
    this.tappedCodes.clear();
    this.moveX = mx;
    this.moveY = my;

    if (padActive && !keyboardActive) this.device = 'gamepad';
    else if (keyboardActive) this.device = 'keyboard';
  }

  isDown(action: Action): boolean {
    return this.held.has(action);
  }

  pressed(action: Action): boolean {
    return this.justPressed.has(action);
  }

  released(action: Action): boolean {
    return this.prevHeld.has(action) && !this.held.has(action);
  }

  /** -1 / 0 / 1 per axis. Y grows downwards (towards the viewer). */
  get move(): { x: number; y: number } {
    return { x: this.moveX, y: this.moveY };
  }

  /** Last device used; tutorial hints show its button names. */
  get lastDevice(): InputDevice {
    return this.device;
  }

  /** Clears edges, e.g. so the key that closed a dialog doesn't also punch. */
  consumeAll(): void {
    this.justPressed.clear();
  }

  private rebuildBoundCodes(): void {
    this.boundCodes.clear();
    for (const action of ALL_ACTIONS) for (const code of this.keyBindings[action]) this.boundCodes.add(code);
  }

  private readonly onKeyDown = (e: Event): void => {
    const key = e as unknown as KeyLike;
    if (this.boundCodes.has(key.code)) key.preventDefault?.();
    if (key.repeat) return;
    this.downCodes.add(key.code);
    this.tappedCodes.add(key.code);
  };

  private readonly onKeyUp = (e: Event): void => {
    const key = e as unknown as KeyLike;
    this.downCodes.delete(key.code);
  };

  private readonly onBlur = (): void => {
    this.downCodes.clear();
  };
}

/** Human-readable button name for hints, in Russian UI. */
export function actionLabel(action: Action, device: InputDevice): string {
  if (device === 'gamepad') {
    const pad: Partial<Record<Action, string>> = {
      punch: 'X', box: 'Y', jump: 'A', interact: 'B', sprint: 'RB', pause: 'Start', confirm: 'A', back: 'B',
      left: 'стик', right: 'стик', up: 'стик', down: 'стик',
    };
    return pad[action] ?? action;
  }
  const keys: Partial<Record<Action, string>> = {
    punch: 'Z', box: 'X', jump: 'Пробел', interact: 'E', sprint: 'Shift', pause: 'Esc', confirm: 'Enter', back: 'Esc',
    left: 'A', right: 'D', up: 'W', down: 'S',
  };
  return keys[action] ?? action;
}
