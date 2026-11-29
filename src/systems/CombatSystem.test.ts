import { describe, expect, it } from 'vitest';
import { COURIER_MOVES, inStrikeRange, pickTargets } from './CombatSystem';

describe('CombatSystem', () => {
  const me = { x: 100, y: 140, z: 0, facing: 1 as const };

  it('hits in front within range and ±12 px of depth', () => {
    expect(inStrikeRange(me, { x: 120, y: 140, z: 0 }, 22)).toBe(true);
    expect(inStrikeRange(me, { x: 120, y: 152, z: 0 }, 22)).toBe(true);
    expect(inStrikeRange(me, { x: 120, y: 153, z: 0 }, 22)).toBe(false);
    expect(inStrikeRange(me, { x: 80, y: 140, z: 0 }, 22)).toBe(false);
    expect(inStrikeRange(me, { x: 140, y: 140, z: 0 }, 22)).toBe(false);
  });

  it('jabs hit the closest target, the box hits everyone in range', () => {
    const targets = [
      { x: 118, y: 140, z: 0 },
      { x: 110, y: 142, z: 0 },
      { x: 130, y: 138, z: 0 },
    ];
    expect(pickTargets(me, COURIER_MOVES.jab, targets)).toEqual([targets[1]]);
    expect(pickTargets(me, COURIER_MOVES.box, targets)).toHaveLength(3);
  });
});
