import { describe, expect, it } from 'vitest';
import { InputManager, mapGamepadButton, mapKeyboard } from '../../src/core/InputManager';

describe('InputManager', () => {
  it('press → isDown и wasPressed', () => {
    const input = new InputManager();
    input.press('ATTACK');
    expect(input.isDown('ATTACK')).toBe(true);
    expect(input.wasPressed('ATTACK')).toBe(true);
  });

  it('wasPressed срабатывает один раз (edge)', () => {
    const input = new InputManager();
    input.press('JUMP');
    expect(input.wasPressed('JUMP')).toBe(true);
    input.endFrame();
    expect(input.wasPressed('JUMP')).toBe(false);
    expect(input.isDown('JUMP')).toBe(true);
  });

  it('release убирает удержание', () => {
    const input = new InputManager();
    input.press('RIGHT');
    input.release('RIGHT');
    expect(input.isDown('RIGHT')).toBe(false);
  });

  it('клавиши мапятся на действия', () => {
    expect(mapKeyboard('KeyZ')).toContain('ATTACK');
    expect(mapKeyboard('KeyX')).toContain('HEAVY');
    expect(mapKeyboard('Space')).toContain('JUMP');
    expect(mapKeyboard('KeyE')).toEqual(['INTERACT', 'CONFIRM']);
    expect(mapKeyboard('Escape')).toEqual(['PAUSE', 'CANCEL']);
    expect(mapKeyboard('KeyQ')).toEqual(['USE_ITEM']);
    expect(mapKeyboard('KeyC')).toEqual(['DODGE']);
  });

  it('геймпад мапится на действия', () => {
    expect(mapGamepadButton(0)).toContain('JUMP');
    expect(mapGamepadButton(2)).toContain('ATTACK');
    expect(mapGamepadButton(3)).toContain('HEAVY');
    expect(mapGamepadButton(4)).toContain('USE_ITEM');
    expect(mapGamepadButton(5)).toContain('DODGE');
    expect(mapGamepadButton(9)).toContain('PAUSE');
  });
});
