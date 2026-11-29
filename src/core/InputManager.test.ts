import { describe, expect, it } from 'vitest';
import { InputManager, type KeyEventSource, type PadLike } from './InputManager';

class FakeKeys implements KeyEventSource {
  private listeners = new Map<string, ((e: Event) => void)[]>();
  addEventListener(type: string, l: (e: Event) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), l]);
  }
  removeEventListener(type: string, l: (e: Event) => void) {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((x) => x !== l));
  }
  emit(type: 'keydown' | 'keyup' | 'blur', code = '', repeat = false) {
    for (const l of this.listeners.get(type) ?? []) l({ code, repeat, preventDefault() {} } as unknown as Event);
  }
}

function pad(pressed: number[] = [], axes: number[] = [0, 0]): PadLike {
  return { connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

describe('InputManager', () => {
  it('reports press edges once and held state while down', () => {
    const keys = new FakeKeys();
    const input = new InputManager(keys, null);
    keys.emit('keydown', 'KeyZ');
    input.poll();
    expect(input.pressed('punch')).toBe(true);
    expect(input.isDown('punch')).toBe(true);
    input.poll();
    expect(input.pressed('punch')).toBe(false);
    expect(input.isDown('punch')).toBe(true);
    keys.emit('keyup', 'KeyZ');
    input.poll();
    expect(input.released('punch')).toBe(true);
  });

  it('keeps a tap that is released before the next tick', () => {
    const keys = new FakeKeys();
    const input = new InputManager(keys, null);
    keys.emit('keydown', 'KeyE');
    keys.emit('keyup', 'KeyE');
    input.poll();
    expect(input.pressed('interact')).toBe(true);
    input.poll();
    expect(input.isDown('interact')).toBe(false);
  });

  it('ignores key repeat and clears on blur', () => {
    const keys = new FakeKeys();
    const input = new InputManager(keys, null);
    keys.emit('keydown', 'ArrowRight');
    input.poll();
    keys.emit('keydown', 'ArrowRight', true);
    input.poll();
    expect(input.pressed('right')).toBe(false);
    expect(input.move.x).toBe(1);
    keys.emit('blur');
    input.poll();
    expect(input.move.x).toBe(0);
  });

  it('maps the gamepad (XInput layout) and the stick with a deadzone', () => {
    let state = pad([2]);
    const input = new InputManager(null, () => [state]);
    input.poll();
    expect(input.pressed('punch')).toBe(true);
    expect(input.lastDevice).toBe('gamepad');
    state = pad([], [0.2, 0.1]);
    input.poll();
    expect(input.move).toEqual({ x: 0, y: 0 });
    state = pad([], [-0.9, 0.6]);
    input.poll();
    expect(input.move).toEqual({ x: -1, y: 1 });
    expect(input.isDown('left')).toBe(true);
  });
});
