import { describe, expect, it } from 'vitest';
import { StateMachine } from '../../src/core/StateMachine';

describe('StateMachine', () => {
  it('переход вызывает exit старого и enter нового', () => {
    const sm = new StateMachine();
    const order: string[] = [];
    sm.on('Title', undefined, () => order.push('exit:Title'));
    sm.on('Play', () => order.push('enter:Play'));
    sm.transition('Play');
    expect(sm.current).toBe('Play');
    expect(order).toEqual(['exit:Title', 'enter:Play']);
  });

  it('переход в то же состояние возвращает false', () => {
    const sm = new StateMachine();
    let enters = 0;
    sm.on('Title', () => enters++);
    expect(sm.transition('Title')).toBe(false);
    expect(enters).toBe(0);
  });
});
