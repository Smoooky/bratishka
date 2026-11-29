import { describe, expect, it } from 'vitest';
import { createNewSave } from '../state/SaveState';
import { compileCondition, ConditionError } from './conditions';

describe('requires mini-language', () => {
  const s = createNewSave();
  s.karma = 25;
  s.policeHeat = 0;
  s.flags.act1_taxi_helped = true;

  it.each([
    ['karma >= 20', true],
    ['karma <= -20', false],
    ['heat == 0', true],
    ['heat >= 2', false],
    ['money >= 10000', false],
    ['money >= 200', true],
    ['flag:act1_taxi_helped', true],
    ['not flag:act1_watch_pawned', true],
    ['has:FATHER_WATCH', true],
    ['not has:SEALED_PACKAGE', true],
    ['flag:act1_taxi_helped && karma < 20', false],
    [null, true],
    ['', true],
  ])('%s → %s', (src, expected) => {
    expect(compileCondition(src)(s)).toBe(expected);
  });

  it('rejects typos at load time', () => {
    expect(() => compileCondition('karme >= 20')).toThrow(ConditionError);
    expect(() => compileCondition('flag act1')).toThrow(ConditionError);
    expect(() => compileCondition('karma => 20')).toThrow(ConditionError);
  });
});
