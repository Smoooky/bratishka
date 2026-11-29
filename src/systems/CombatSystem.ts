/**
 * Hit detection and hit resolution for the 2.5D belt-scroller
 * (02-game-design §1, §2, §5.9).
 *
 * X runs along the street, Y is depth on the sidewalk, Z is height (jumps).
 * A strike connects when the target is in front of the attacker within the
 * move's range, and the two feet lines are at most 12 px apart in Y.
 */

export const DEPTH_TOLERANCE = 12;
/** How much height difference still connects (jump kick vs standing target). */
export const HEIGHT_TOLERANCE = 28;
/** Half the body width used for reach. */
export const BODY_HALF_WIDTH = 6;

export interface MoveDef {
  readonly name: string;
  readonly damage: number;
  readonly range: number;
  /** Total length in ticks. */
  readonly duration: number;
  /** Tick (from 0) on which the hit is checked. */
  readonly activeTick: number;
  readonly knockback: number;
  readonly knockdown: boolean;
  /** Hitstun on the target, ticks. */
  readonly stun: number;
  /** Hits every target in range instead of the nearest one. */
  readonly aoe: boolean;
  readonly hitstop: number;
  readonly shake: number;
}

/** Courier moves from 02-game-design §2 (table of moves) and §5.9 (combo physics). */
export const COURIER_MOVES = {
  jab: { name: 'jab', damage: 12, range: 22, duration: 10, activeTick: 3, knockback: 2, knockdown: false, stun: 12, aoe: false, hitstop: 0, shake: 0 },
  cross: { name: 'cross', damage: 12, range: 22, duration: 10, activeTick: 3, knockback: 3, knockdown: false, stun: 12, aoe: false, hitstop: 0, shake: 0 },
  kick: { name: 'kick', damage: 20, range: 24, duration: 14, activeTick: 5, knockback: 18, knockdown: false, stun: 20, aoe: false, hitstop: 2, shake: 0 },
  box: { name: 'box', damage: 28, range: 32, duration: 22, activeTick: 9, knockback: 28, knockdown: true, stun: 20, aoe: true, hitstop: 4, shake: 6 },
  jumpKick: { name: 'jumpKick', damage: 18, range: 24, duration: 14, activeTick: 2, knockback: 12, knockdown: true, stun: 20, aoe: false, hitstop: 2, shake: 0 },
} as const satisfies Record<string, MoveDef>;

export const COMBO_CHAIN = [COURIER_MOVES.jab, COURIER_MOVES.cross, COURIER_MOVES.kick] as const;
/** Ticks after a combo hit during which the next press continues the chain. */
export const COMBO_WINDOW = 12;
/** i-frames after taking damage. */
export const COURIER_IFRAMES = 35;
/** Hungry courier hits a bit softer (02-game-design §2). */
export const HUNGRY_DAMAGE_FACTOR = 0.85;

export interface Body {
  x: number;
  y: number;
  z: number;
}

export interface Attacker extends Body {
  facing: 1 | -1;
}

export function inStrikeRange(attacker: Attacker, target: Body, range: number): boolean {
  const ahead = (target.x - attacker.x) * attacker.facing;
  if (ahead < -BODY_HALF_WIDTH || ahead > range + BODY_HALF_WIDTH) return false;
  if (Math.abs(attacker.y - target.y) > DEPTH_TOLERANCE) return false;
  return Math.abs(attacker.z - target.z) <= HEIGHT_TOLERANCE;
}

/** Targets a move hits: all in range for AOE moves, otherwise the closest one. */
export function pickTargets<T extends Body>(attacker: Attacker, move: MoveDef, targets: readonly T[]): T[] {
  const inRange = targets.filter((t) => inStrikeRange(attacker, t, move.range));
  if (move.aoe || inRange.length <= 1) return inRange;
  let best = inRange[0]!;
  for (const t of inRange) if (Math.abs(t.x - attacker.x) < Math.abs(best.x - attacker.x)) best = t;
  return [best];
}
