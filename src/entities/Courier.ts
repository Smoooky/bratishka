/**
 * The courier, Sanya (02-game-design §2, §7).
 *
 * Movement on X/Y, sprint with stamina, hidden hunger tiers, the 3-hit combo,
 * the thermal-box swing, jump and jump kick, and riding a scooter or bike.
 * Resources (hp, stamina, hunger) live on SaveState so they carry between acts.
 */

import {
  COMBO_CHAIN,
  COMBO_WINDOW,
  COURIER_IFRAMES,
  COURIER_MOVES,
  HUNGRY_DAMAGE_FACTOR,
  type MoveDef,
} from '../systems/CombatSystem';
import { TICKS_PER_GAME_MINUTE, TICKS_PER_SECOND } from '../core/GameLoop';
import { clamp, type SaveState, type VehicleType } from '../state/SaveState';
import { Actor } from './Actor';

export const BASE_SPEED_X = 1.6;
export const BASE_SPEED_Y = 1.15;
export const SPRINT_FACTOR = 1.6;
export const VEHICLE_FACTOR: Record<VehicleType, number> = { bike: 2.5, scooter: 2.2 };
export const JUMP_VELOCITY = 3.4;

const STAMINA_DRAIN_PER_TICK = 20 / TICKS_PER_SECOND;
const STAMINA_REGEN_PER_TICK = 35 / TICKS_PER_SECOND;
/** Hunger 100 → 0 in ~45 game minutes. */
const HUNGER_DECAY_PER_TICK = 100 / (45 * TICKS_PER_GAME_MINUTE);

export type HungerTier = 'fed' | 'neutral' | 'hungry';

export function hungerTier(hunger: number): HungerTier {
  if (hunger >= 66) return 'fed';
  if (hunger < 33) return 'hungry';
  return 'neutral';
}

const HUNGER_MODS: Record<HungerTier, { drain: number; regen: number; sprint: number; damage: number }> = {
  fed: { drain: 0.75, regen: 1.25, sprint: 1.1, damage: 1 },
  neutral: { drain: 1, regen: 1, sprint: 1, damage: 1 },
  hungry: { drain: 1.5, regen: 0.5, sprint: 0, damage: HUNGRY_DAMAGE_FACTOR },
};

export interface CourierControls {
  moveX: number;
  moveY: number;
  sprint: boolean;
  punch: boolean;
  box: boolean;
  jump: boolean;
}

export interface CourierHooks {
  /** A move reached its active tick; the world resolves who gets hit. */
  strike(move: MoveDef, damage: number): void;
}

export class Courier extends Actor {
  riding = false;
  private move: MoveDef | null = null;
  private comboStep = 0;
  private comboTimer = 0;
  private queuedCombo = false;
  private airKickUsed = false;
  sprinting = false;

  constructor(x: number, y: number, hp: number) {
    super(x, y, 100);
    this.hp = hp;
  }

  get currentMove(): MoveDef | null {
    return this.move;
  }

  /** Bounds: [minX, maxX] for the camera/lock window, [minY, maxY] walkable depth. */
  update(c: CourierControls, state: SaveState, bounds: { minX: number; maxX: number; minY: number; maxY: number }, hooks: CourierHooks): void {
    this.beginTick();
    state.hunger = clamp(state.hunger - HUNGER_DECAY_PER_TICK, 0, 100);
    const tier = hungerTier(state.hunger);
    const mods = HUNGER_MODS[tier];

    if (this.comboTimer > 0 && --this.comboTimer === 0 && !this.move) this.comboStep = 0;

    switch (this.phase) {
      case 'hurt':
        if (this.phaseTicks >= 0) this.setPhase('idle');
        break;
      case 'down':
        if (this.grounded && this.phaseTicks >= 50 && this.alive) {
          this.setPhase('idle');
          this.invuln = COURIER_IFRAMES;
        }
        break;
      case 'attack':
        this.updateAttack(c, hooks, mods.damage);
        break;
      default:
        this.updateFree(c, state, mods);
    }

    if (!this.sprinting && this.phase !== 'attack') {
      state.stamina = clamp(state.stamina + STAMINA_REGEN_PER_TICK * mods.regen, 0, 100);
    }

    this.physics();
    this.x = clamp(this.x, bounds.minX, bounds.maxX);
    this.y = clamp(this.y, bounds.minY, bounds.maxY);
    state.hp = this.hp;
  }

  /** Gets on / off the vehicle the courier has. Returns the new riding state. */
  toggleRide(state: SaveState): boolean {
    if (!state.vehicle || !this.grounded || this.phase === 'attack') return this.riding;
    this.riding = !this.riding;
    return this.riding;
  }

  dismount(): void {
    this.riding = false;
  }

  hurtBy(move: MoveDef, damage: number, fromX: number): boolean {
    const landed = this.takeHit(move, damage, fromX);
    if (landed) {
      this.riding = false;
      this.move = null;
      this.comboStep = 0;
      this.sprinting = false;
      if (this.phase === 'hurt') this.invuln = COURIER_IFRAMES;
    }
    return landed;
  }

  private updateFree(c: CourierControls, state: SaveState, mods: (typeof HUNGER_MODS)[HungerTier]): void {
    // Fighting on a vehicle is not allowed: an attack press gets you off instead.
    if (this.riding && (c.punch || c.box)) {
      this.riding = false;
      return;
    }

    if (!this.grounded) {
      if (c.punch && !this.airKickUsed) {
        this.airKickUsed = true;
        this.startMove(COURIER_MOVES.jumpKick);
        this.phase = 'attack';
        return;
      }
      this.walk(c, state, mods, 0.8);
      return;
    }
    this.airKickUsed = false;

    if (c.jump && !this.riding) {
      this.vz = JUMP_VELOCITY;
      this.z = 0.01;
      this.setPhase('jump');
      this.walk(c, state, mods, 0.8);
      return;
    }
    if (c.box) {
      this.startMove(COURIER_MOVES.box);
      this.comboStep = 0;
      return;
    }
    if (c.punch) {
      const move = COMBO_CHAIN[this.comboStep % COMBO_CHAIN.length]!;
      this.startMove(move);
      return;
    }
    this.walk(c, state, mods, 1);
  }

  private walk(c: CourierControls, state: SaveState, mods: (typeof HUNGER_MODS)[HungerTier], airFactor: number): void {
    const moving = c.moveX !== 0 || c.moveY !== 0;
    const canSprint = !this.riding && mods.sprint > 0 && state.stamina > 0 && this.grounded;
    this.sprinting = moving && c.sprint && canSprint;

    let factor = 1;
    if (this.riding && state.vehicle) factor = VEHICLE_FACTOR[state.vehicle];
    else if (this.sprinting) factor = SPRINT_FACTOR * mods.sprint;
    if (this.sprinting) state.stamina = clamp(state.stamina - STAMINA_DRAIN_PER_TICK * mods.drain, 0, 100);

    this.x += c.moveX * BASE_SPEED_X * factor * airFactor;
    this.y += c.moveY * BASE_SPEED_Y * (this.riding ? 1.2 : factor > 1 ? 1.2 : 1) * airFactor;
    if (c.moveX !== 0) this.facing = c.moveX > 0 ? 1 : -1;
    if (this.grounded) {
      const next = moving ? 'walk' : 'idle';
      if (this.phase !== next) this.setPhase(next);
    }
  }

  private startMove(move: MoveDef): void {
    this.move = move;
    this.queuedCombo = false;
    this.sprinting = false;
    this.setPhase('attack');
  }

  private updateAttack(c: CourierControls, hooks: CourierHooks, damageFactor: number): void {
    const move = this.move!;
    const t = this.phaseTicks - 1;
    if (t === move.activeTick) hooks.strike(move, Math.round(move.damage * damageFactor));
    const inChain = move !== COURIER_MOVES.box && move !== COURIER_MOVES.jumpKick;
    if (inChain && c.punch && t > move.activeTick) this.queuedCombo = true;

    // The jump kick lasts until landing.
    if (move === COURIER_MOVES.jumpKick && this.grounded && t > move.activeTick) {
      this.endMove();
      return;
    }
    if (t >= move.duration - 1 && move !== COURIER_MOVES.jumpKick) {
      if (inChain) {
        this.comboStep = (this.comboStep + 1) % COMBO_CHAIN.length;
        this.comboTimer = COMBO_WINDOW;
        if (this.queuedCombo && this.comboStep !== 0) {
          this.startMove(COMBO_CHAIN[this.comboStep]!);
          return;
        }
      }
      this.endMove();
    }
  }

  private endMove(): void {
    this.move = null;
    this.queuedCombo = false;
    this.setPhase(this.grounded ? 'idle' : 'jump');
  }
}
