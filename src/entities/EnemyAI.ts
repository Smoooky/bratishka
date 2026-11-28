import { Actor } from './Actor';
import { ENEMY_DEFS, type EnemyType } from './enemyDefs';

export type EnemyState = 'patrol' | 'aggro' | 'attack' | 'hitstun' | 'down';

export const AGGRO_RANGE = 180;
export const ATTACK_RANGE = 24;
export const PX_PER_FRAME = 60; // px/кадр → px/сек

/**
 * Враг (docs/02 §3, docs/07 §4): патруль → агро → атака, кулдауны,
 * особые типы (карманник крадёт, ППС блокирует щитом).
 * `state` (Actor) — физика; `aiState` — поведение.
 */
export class Enemy extends Actor {
  readonly type: EnemyType;
  aiState: EnemyState = 'patrol';
  /** ППС/ОМОН: блокирует лёгкие удары щитом. */
  shieldBlocked: boolean;
  /** Карманник: контакт = попытка кражи. */
  stealOnContact: boolean;
  /** Сбит с ног (лежит). */
  knockedDown = false;

  private attackTimer = 0;
  private hitstunTimer = 0;

  constructor(id: string, type: EnemyType, x: number, y: number) {
    const def = ENEMY_DEFS[type];
    super({ id, kind: 'enemy', x, y, hp: def.hp, anim: 'idle' });
    this.type = type;
    this.shieldBlocked = type === 'PPS';
    this.stealOnContact = type === 'PICKPOCKET';
  }

  get damage(): number {
    return ENEMY_DEFS[this.type].damage;
  }

  get dropRange(): [number, number] {
    const d = ENEMY_DEFS[this.type];
    return [d.dropMin, d.dropMax];
  }

  /** Поведение: агро при близости или активном бое, атака в диапазоне. */
  updateAI(dt: number, playerX: number, playerY: number, combatActive: boolean): void {
    if (!this.alive) return;

    if (this.hitstunTimer > 0) {
      this.hitstunTimer -= dt;
      if (this.hitstunTimer <= 0) this.knockedDown = false;
      this.aiState = 'hitstun';
      this.state.vx = 0;
      this.state.vy = 0;
      this.update(dt);
      return;
    }

    const dx = playerX - this.state.x;
    const dy = playerY - this.state.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= AGGRO_RANGE || combatActive) {
      if (dist > ATTACK_RANGE) {
        this.aiState = 'aggro';
        const nx = dx / dist;
        const ny = dy / dist;
        this.state.vx = nx * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
        this.state.vy = ny * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
      } else {
        this.state.vx = 0;
        this.state.vy = 0;
        if (this.attackTimer <= 0) {
          this.aiState = 'attack';
          this.attackTimer = ENEMY_DEFS[this.type].cooldown;
        } else {
          this.aiState = 'aggro';
        }
      }
      if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;
    } else {
      this.aiState = 'patrol';
      this.state.vx = 0;
      this.state.vy = 0;
    }

    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.update(dt);
  }

  /** Урон атаки, если сейчас атакующее действие. */
  attackDamage(): number {
    return this.aiState === 'attack' ? this.damage : 0;
  }

  stun(seconds: number): void {
    this.hitstunTimer = Math.max(this.hitstunTimer, seconds);
  }

  /** Сбить с ног: лежит ~1 сек. */
  knockDown(): void {
    this.hitstunTimer = Math.max(this.hitstunTimer, 1.0);
    this.knockedDown = true;
  }
}
