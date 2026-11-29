/** Управление (docs/02 §1): действия + edge-детекция. Источники (клавиатура/геймпад) кормят press/release. */

export type Action =
  | 'LEFT'
  | 'RIGHT'
  | 'UP'
  | 'DOWN'
  | 'ATTACK'
  | 'HEAVY'
  | 'JUMP'
  | 'SPRINT'
  | 'DODGE'
  | 'USE_ITEM'
  | 'QUESTS'
  | 'INTERACT'
  | 'PAUSE'
  | 'CONFIRM'
  | 'CANCEL';

export const ACTIONS: Action[] = [
  'LEFT',
  'RIGHT',
  'UP',
  'DOWN',
  'ATTACK',
  'HEAVY',
  'JUMP',
  'SPRINT',
  'DODGE',
  'USE_ITEM',
  'QUESTS',
  'INTERACT',
  'PAUSE',
  'CONFIRM',
  'CANCEL',
];

/** Клавиатура: KeyboardEvent.code → действия (docs/02 §1). */
const KEYBOARD_MAP: Record<string, Action[]> = {
  KeyW: ['UP'],
  ArrowUp: ['UP'],
  KeyS: ['DOWN'],
  ArrowDown: ['DOWN'],
  KeyA: ['LEFT'],
  ArrowLeft: ['LEFT'],
  KeyD: ['RIGHT'],
  ArrowRight: ['RIGHT'],
  KeyZ: ['ATTACK'],
  KeyJ: ['ATTACK'],
  KeyX: ['HEAVY'],
  KeyK: ['HEAVY'],
  Space: ['JUMP'],
  KeyL: ['JUMP'],
  ShiftLeft: ['SPRINT'],
  ShiftRight: ['SPRINT'],
  KeyC: ['DODGE'],
  ControlLeft: ['DODGE'],
  KeyQ: ['USE_ITEM'],
  Tab: ['QUESTS'],
  KeyE: ['INTERACT', 'CONFIRM'],
  Enter: ['INTERACT', 'CONFIRM'],
  NumpadEnter: ['INTERACT', 'CONFIRM'],
  Escape: ['PAUSE', 'CANCEL'],
};

export function mapKeyboard(code: string): Action[] {
  return KEYBOARD_MAP[code] ?? [];
}

/** Геймпад (стандартная раскладка): A=прыжок, B=взаимодействие, X=удар, Y=короб, Start=пауза, D-Pad. */
const GAMEPAD_BUTTON_MAP: Record<number, Action[]> = {
  0: ['JUMP'],
  1: ['INTERACT', 'CONFIRM'],
  2: ['ATTACK'],
  3: ['HEAVY'],
  4: ['USE_ITEM'],
  5: ['DODGE'],
  8: ['QUESTS'],
  9: ['PAUSE', 'CANCEL'],
  12: ['UP'],
  13: ['DOWN'],
  14: ['LEFT'],
  15: ['RIGHT'],
};

export function mapGamepadButton(index: number): Action[] {
  return GAMEPAD_BUTTON_MAP[index] ?? [];
}

export class InputManager {
  private down = new Set<Action>();
  private pressed = new Set<Action>();

  press(action: Action): void {
    if (!this.down.has(action)) {
      this.down.add(action);
      this.pressed.add(action);
    }
  }

  release(action: Action): void {
    this.down.delete(action);
  }

  isDown(action: Action): boolean {
    return this.down.has(action);
  }

  /** Сработало на этом тике (edge). */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }

  /** Вызывать в конце тика — сбрасывает edge-состояние. */
  endFrame(): void {
    this.pressed.clear();
  }
}
