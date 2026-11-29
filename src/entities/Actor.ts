/**
 * Base 2.5D actor (04-tech-spec §2): position on the street (x), depth (y),
 * height (z), facing, HP and the shared hurt/knockdown handling.
 * Previous-tick position is kept for render interpolation.
 */

import type { MoveDef } from '../systems/CombatSystem';

export const GRAVITY = 0.25;
/** Ticks an actor stays on the ground after a knockdown before getting up. */
export const KNOCKDOWN_TICKS = 50;

export type ActorPhase = 'idle' | 'walk' | 'attack' | 'windup' | 'recover' | 'hurt' | 'down' | 'dead' | 'jump';

export class Actor {
  x: number;
  y: number;
  z = 0;
  vz = 0;
  /** Knockback velocity along X, decays each tick. */
  pushX = 0;
  facing: 1 | -1 = 1;
  hp: number;
  phase: ActorPhase = 'idle';
  phaseTicks = 0;
  /** Ticks of invulnerability left. */
  invuln = 0;

  prevX: number;
  prevY: number;
  prevZ = 0;

  constructor(
    x: number,
    y: number,
    public readonly maxHp: number,
  ) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.hp = maxHp;
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  get grounded(): boolean {
    return this.z <= 0;
  }

  /** Can be hit right now. */
  get vulnerable(): boolean {
    return this.alive && this.invuln <= 0 && this.phase !== 'down' && this.phase !== 'dead';
  }

  setPhase(phase: ActorPhase): void {
    this.phase = phase;
    this.phaseTicks = 0;
  }

  beginTick(): void {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    this.phaseTicks++;
    if (this.invuln > 0) this.invuln--;
  }

  /** Vertical motion and knockback slide. */
  physics(): void {
    if (this.z > 0 || this.vz !== 0) {
      this.vz -= GRAVITY;
      this.z += this.vz;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
    }
    if (this.pushX !== 0) {
      this.x += this.pushX;
      this.pushX *= 0.7;
      if (Math.abs(this.pushX) < 0.1) this.pushX = 0;
    }
  }

  /**
   * Applies a strike from `fromX`. Returns true when it landed.
   * `damage` may differ from move.damage (hunger, rage modifiers).
   */
  takeHit(move: MoveDef, damage: number, fromX: number): boolean {
    if (!this.vulnerable) return false;
    this.hp = Math.max(0, this.hp - damage);
    const dir = this.x >= fromX ? 1 : -1;
    // Knockback in px spread over the slide: total distance ≈ pushX / (1 - 0.7).
    this.pushX = dir * move.knockback * 0.3;
    this.facing = dir === 1 ? -1 : 1;
    if (this.hp <= 0 || move.knockdown) {
      this.setPhase('down');
      if (move.knockdown) this.vz = 2;
    } else {
      this.setPhase('hurt');
      this.phaseTicks = -move.stun;
    }
    return true;
  }

  /** Interpolated position for rendering. */
  lerp(alpha: number): { x: number; y: number; z: number } {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
      z: this.prevZ + (this.z - this.prevZ) * alpha,
    };
  }
}
