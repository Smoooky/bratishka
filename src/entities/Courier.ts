import type { Facing } from '../contracts/actor';
import { Actor } from './Actor';

/** Порог «сытый» (docs/07 §2). */
export const HUNGER_FULL = 66;
/** Порог «голодный» (docs/07 §2). */
export const HUNGER_HUNGRY = 33;
/** Максимум стамины (docs/07 §2). */
export const MAX_STAMINA = 100;
/** Максимум голода (docs/07 §2). */
export const MAX_HUNGER = 100;

/** Базовая скорость: px/сек (замедлена к реалистичной — 320×180, персонаж ~25px). */
const WALK_SPEED_X = 0.9 * 60; // 54 px/сек
const WALK_SPEED_Y = 0.65 * 60; // 39 px/сек
/** Множитель спринта (docs/07 §2). */
const SPRINT_MULT = 1.45;
/** Расход стамины на спринте, /сек (docs/07 §2). */
const STAMINA_SPRINT_DRAIN = 20;
/** Восстановление стамины, /сек (docs/07 §2). */
const STAMINA_REGEN = 35;
/** Задержка перед восстановлением, сек (docs/07 §2). */
const STAMINA_REGEN_DELAY = 0.5;

export interface MoveInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export interface CourierInit {
  id: string;
  x: number;
  y: number;
  z?: number;
  hp?: number;
  maxHp?: number;
  facing?: Facing;
  hunger?: number;
  stamina?: number;
}

/**
 * Курьер (T2-02, T2-03, docs/07 §2): движение X/Y, спринт, стамина и голод.
 * Голодный (<33): спринт недоступен, реген стамины ×0.5 (штрафа урона нет, дизайн-ревью §16).
 */
export class Courier extends Actor {
  /** Стамина 0..100. */
  stamina: number;
  /** Голод 0..100, скрытый бар. */
  hunger: number;
  /** Запрос спринта (удержание кнопки); фактический — с учётом голода/стамины. */
  sprinting = false;
  /** Режим «Ярость» после слома: +25% урона (docs/07 §2). */
  rage = false;
  /** Множитель скорости транспорта (самокат/велосипед), docs/16 §6.1. */
  vehicleMult = 1;

  private regenTimer = 0;

  constructor(init: CourierInit) {
    super({
      id: init.id,
      kind: 'courier',
      x: init.x,
      y: init.y,
      z: init.z,
      hp: init.hp ?? 100,
      maxHp: init.maxHp ?? 100,
      facing: init.facing,
    });
    this.stamina = Math.min(MAX_STAMINA, Math.max(0, init.stamina ?? MAX_STAMINA));
    this.hunger = Math.min(MAX_HUNGER, Math.max(0, init.hunger ?? MAX_HUNGER));
  }

  get hungerLevel(): 'full' | 'neutral' | 'hungry' {
    if (this.hunger >= HUNGER_FULL) return 'full';
    if (this.hunger < HUNGER_HUNGRY) return 'hungry';
    return 'neutral';
  }

  isHungry(): boolean {
    return this.hunger < HUNGER_HUNGRY;
  }

  /** Эффективный спринт: запрошен, не голоден, есть стамина. */
  isSprinting(): boolean {
    return this.sprinting && !this.isHungry() && this.stamina > 0;
  }

  /** Множитель урона: «Ярость» +25%; штрафа голода нет (дизайн-ревью §16). */
  get damageMultiplier(): number {
    return this.rage ? 1.25 : 1;
  }

  /**
   * Движение по вводу (вызывать раз в кадр): обновляет скорость, facing,
   * стамину (трата/реген) и позицию через Actor.update.
   */
  move(input: MoveInput, dt: number): void {
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const moving = dx !== 0 || dy !== 0;
    const mounted = this.vehicleMult > 1;
    const sprint = moving && !mounted && this.sprinting && !this.isHungry() && this.stamina > 0;

    // транспорт заменяет спринт (×2.2/×2.5), не суммируется с ним
    const mult = mounted ? this.vehicleMult : sprint ? SPRINT_MULT : 1;
    this.state.vx = dx * WALK_SPEED_X * mult;
    this.state.vy = dy * WALK_SPEED_Y * mult;
    if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;

    if (sprint) {
      this.stamina = Math.max(0, this.stamina - STAMINA_SPRINT_DRAIN * dt);
      this.regenTimer = STAMINA_REGEN_DELAY;
      if (this.stamina <= 0) this.sprinting = false;
    } else {
      if (this.regenTimer > 0) {
        this.regenTimer = Math.max(0, this.regenTimer - dt);
      }
      if (this.regenTimer <= 0) {
        const rate = STAMINA_REGEN * (this.isHungry() ? 0.5 : 1);
        this.stamina = Math.min(MAX_STAMINA, this.stamina + rate * dt);
      }
    }

    this.update(dt);
  }
}
