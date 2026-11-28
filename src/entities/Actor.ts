import type {
  Actor as ActorContract,
  ActorKind,
  ActorState,
  Facing,
  Hitbox,
  Rect,
} from '../contracts/actor';

/** Параметры создания актёра (T2-01). */
export interface ActorInit {
  id: string;
  kind: ActorKind;
  x: number;
  y: number;
  /** Высота над землёй (прыжки). */
  z?: number;
  hp: number;
  maxHp?: number;
  facing?: Facing;
  anim?: string;
  hurtbox?: Rect;
  hitbox?: Hitbox | null;
}

/**
 * Базовый актёр боя (T2-01, docs/02 §1): позиция/скорости в `state`,
 * хитбоксы, отрисовка по глубине (zIndex = y), урон и простое движение.
 * Соответствует замороженному контракту `Actor` из `contracts/actor`.
 */
export class Actor implements ActorContract {
  readonly id: string;
  readonly kind: ActorKind;
  state: ActorState;
  hurtbox: Rect;
  hitbox: Hitbox | null;
  alive: boolean;

  constructor(init: ActorInit) {
    this.id = init.id;
    this.kind = init.kind;
    const maxHp = init.maxHp ?? init.hp;
    this.state = {
      x: init.x,
      y: init.y,
      z: init.z ?? 0,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: init.hp,
      maxHp,
      facing: init.facing ?? 1,
      anim: init.anim ?? 'idle',
      animFrame: 0,
    };
    this.hurtbox = init.hurtbox ?? { x: init.x, y: init.y, w: 16, h: 24 };
    this.hitbox = init.hitbox ?? null;
    this.alive = true;
  }

  /** Урон с клампом по [0, maxHp]; при 0 — смерть (alive = false). */
  takeDamage(n: number): void {
    this.state.hp = Math.min(this.state.maxHp, Math.max(0, this.state.hp - n));
    if (this.state.hp <= 0) this.alive = false;
  }

  /** Глубина отрисовки: выше тот, у кого меньше y (docs/02 §1). */
  get zIndex(): number {
    return this.state.y;
  }

  /** Простое интегрирование скорости (px/сек × dt). */
  update(dt: number): void {
    this.state.x += this.state.vx * dt;
    this.state.y += this.state.vy * dt;
    this.state.z += this.state.vz * dt;
  }
}
