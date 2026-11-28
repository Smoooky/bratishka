import { describe, expect, it } from 'vitest';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { evaluateCondition } from '../../src/systems/conditions';

describe('evaluateCondition (docs/05 §1)', () => {
  it('операторы сравнения karma/heat/money', () => {
    const save = createDefaultSaveState(); // karma 0, heat 0, money 1500
    expect(evaluateCondition('karma >= 20', save)).toBe(false);
    expect(evaluateCondition('karma <= 0', save)).toBe(true);
    expect(evaluateCondition('karma == 0', save)).toBe(true);
    expect(evaluateCondition('karma > -1', save)).toBe(true);
    expect(evaluateCondition('karma < 0', save)).toBe(false);
    expect(evaluateCondition('heat == 0', save)).toBe(true);
    expect(evaluateCondition('money >= 10000', save)).toBe(false);
    expect(evaluateCondition('money > 1499', save)).toBe(true);
    expect(evaluateCondition('money < 1500', save)).toBe(false);
  });

  it('отрицательные числа и пробелы', () => {
    const save = createDefaultSaveState();
    save.karma = -30;
    expect(evaluateCondition('karma <= -20', save)).toBe(true);
    expect(evaluateCondition('karma>=-30', save)).toBe(true);
  });

  it('flag:name', () => {
    const save = createDefaultSaveState();
    expect(evaluateCondition('flag:act1_taxi_helped', save)).toBe(false);
    save.flags['act1_taxi_helped'] = true;
    expect(evaluateCondition('flag:act1_taxi_helped', save)).toBe(true);
  });

  it('has:ITEM', () => {
    const save = createDefaultSaveState(); // FATHER_WATCH в инвентаре
    expect(evaluateCondition('has:FATHER_WATCH', save)).toBe(true);
    expect(evaluateCondition('has:SEALED_PACKAGE', save)).toBe(false);
  });

  it('префикс not', () => {
    const save = createDefaultSaveState();
    expect(evaluateCondition('not flag:act1_watch_pawned', save)).toBe(true);
    expect(evaluateCondition('not has:FATHER_WATCH', save)).toBe(false);
    expect(evaluateCondition('not karma >= 20', save)).toBe(true);
    save.flags['x'] = true;
    expect(evaluateCondition('not flag:x', save)).toBe(false);
  });

  it('невалидное условие → false', () => {
    const save = createDefaultSaveState();
    expect(evaluateCondition('karma ~= 20', save)).toBe(false);
    expect(evaluateCondition('', save)).toBe(false);
    expect(evaluateCondition('hp >= 10', save)).toBe(false);
  });
});
