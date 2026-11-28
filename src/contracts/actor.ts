/** Рантайм-модель актёра (docs/09 §3). Без zod — не сериализуется. */

export type ActorKind = 'courier' | 'enemy' | 'civilian' | 'boss' | 'ally';
export type Facing = 1 | -1;

export interface ActorState {
  x: number;
  y: number;
  /** Высота над землёй (прыжки, подброс). */
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  facing: Facing;
  anim: string;
  animFrame: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Hitbox extends Rect {
  damage: number;
  knockback: number;
  hitstun: number;
}

export interface Actor {
  id: string;
  kind: ActorKind;
  state: ActorState;
  hurtbox: Rect;
  hitbox: Hitbox | null;
  alive: boolean;
}
