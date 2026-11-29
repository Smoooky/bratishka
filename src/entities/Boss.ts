import { Actor } from './Actor';
import type { BossType } from './enemyDefs';
import { ENEMY_DEFS, type EnemyType } from './enemyDefs';

export type BossPhaseState = 'idle' | 'telegraph' | 'active' | 'recover';

export interface BossAttack {
  id: string;
  damage: number;
  /** Кадры телеграфа (замах). */
  telegraph: number;
  /** Кадры восстановления (окно уязвимости). */
  recovery: number;
}

export interface BossSummon {
  type: EnemyType;
  count: number;
  /** Порог HP в %, при котором вызывается подмога. */
  atHpPct: number;
}

export interface BossSpec {
  type: BossType;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  /** Атаки фазы 1. */
  phase1: BossAttack[];
  /** Атаки фазы 2 (для двухфазных боссов). */
  phase2?: BossAttack[];
  summon?: BossSummon;
  /** Броня: 50% урона вне окон (docs/07 §5). */
  armor: number;
}

/** Боссы (docs/07 §5). */
export const BOSS_DEFS: Record<BossType, BossSpec> = {
  BOSS_COLLECTOR: {
    type: 'BOSS_COLLECTOR', name: 'Старший коллектор', hp: 160, damage: 18, speed: 1.0,
    phase1: [
      { id: 'heavy', damage: 30, telegraph: 30, recovery: 50 },
      { id: 'dash', damage: 20, telegraph: 20, recovery: 45 },
      { id: 'sweep', damage: 18, telegraph: 18, recovery: 40 },
    ],
    summon: { type: 'GOPNIK', count: 2, atHpPct: 50 },
    armor: 0.5,
  },
  BOSS_TORPEDA: {
    type: 'BOSS_TORPEDA', name: 'Перехватчик «Торпеда»', hp: 170, damage: 18, speed: 1.1,
    phase1: [
      { id: 'backstab', damage: 12, telegraph: 15, recovery: 35 },
      { id: 'dash', damage: 20, telegraph: 20, recovery: 45 },
      { id: 'combo3', damage: 24, telegraph: 18, recovery: 40 },
    ],
    armor: 0.5,
  },
  BOSS_BODYGUARD: {
    type: 'BOSS_BODYGUARD', name: 'Телохранитель', hp: 150, damage: 18, speed: 0.9,
    phase1: [
      { id: 'counter', damage: 18, telegraph: 15, recovery: 35 },
      { id: 'push', damage: 14, telegraph: 20, recovery: 40 },
      { id: 'bat', damage: 22, telegraph: 25, recovery: 45 },
    ],
    armor: 0.5,
  },
  BOSS_COMMANDER: {
    type: 'BOSS_COMMANDER', name: 'Командир охраны', hp: 200, damage: 30, speed: 1.3,
    phase1: [{ id: 'charge', damage: 30, telegraph: 40, recovery: 50 }],
    armor: 0, // внедорожник неуязвим вне окна — обрабатывает логика
  },
  BOSS_BRIDGE: {
    type: 'BOSS_BRIDGE', name: 'Глава охраны у моста', hp: 220, damage: 18, speed: 1.0,
    phase1: [
      { id: 'bat', damage: 24, telegraph: 25, recovery: 45 },
      { id: 'combo2', damage: 28, telegraph: 18, recovery: 40 },
      { id: 'shoulder', damage: 26, telegraph: 22, recovery: 50 },
    ],
    summon: { type: 'CLUB_GUARD', count: 2, atHpPct: 50 },
    armor: 0.5,
  },
  BOSS_BERGMAN: {
    type: 'BOSS_BERGMAN', name: 'Рудольф Бергман', hp: 350, damage: 22, speed: 1.3,
    phase1: [
      { id: 'counter', damage: 20, telegraph: 12, recovery: 35 },
      { id: 'dash', damage: 24, telegraph: 18, recovery: 40 },
      { id: 'glass', damage: 18, telegraph: 25, recovery: 45 },
      { id: 'throw', damage: 12, telegraph: 15, recovery: 30 },
    ],
    phase2: [
      { id: 'combo4', damage: 42, telegraph: 18, recovery: 45 },
      { id: 'grab', damage: 28, telegraph: 20, recovery: 50 },
      { id: 'golf', damage: 26, telegraph: 22, recovery: 40 },
      { id: 'dash2', damage: 24, telegraph: 18, recovery: 45 },
    ],
    armor: 0.5,
  },
};

const FPS = 60;
/** Скорость движения босса, px/сек (замедлена к реалистичной). */
const MOVE_PX = 40;
const ATTACK_RANGE = 28;
const AGGRO_RANGE = 200;

/**
 * Босс (docs/02 §3.1, docs/07 §5): фазы, телеграфы, окна уязвимости,
 * super-armor во время замаха, броня 50% вне окна.
 */
export class Boss extends Actor {
  readonly spec: BossSpec;
  phaseState: BossPhaseState = 'idle';
  phase = 1;
  private attackIndex = 0;
  private timer = 0;
  private currentAttack: BossAttack | null = null;
  summoned = false;
  /** Попала ли активная атака (проверка дистанции на active-кадре). */
  private activeHit = false;
  /** Кадры hit-flash и его цвет (docs/16 §1.3). */
  hitFlash = 0;
  hitFlashColor = '#ffffff';
  /** Оглушение от союзника (бутылка Тимура), сек. */
  private allyStunTimer = 0;

  constructor(id: string, type: BossType, x: number, y: number) {
    const spec = BOSS_DEFS[type];
    super({ id, kind: 'boss', x, y, hp: spec.hp, anim: 'idle' });
    this.spec = spec;
  }

  get inWindow(): boolean {
    return this.phaseState === 'recover';
  }

  get superArmor(): boolean {
    return this.phaseState === 'telegraph' || this.phaseState === 'active';
  }

  /** Оглушён союзником (бутылка Тимура): босс замирает. */
  get allyStunned(): boolean {
    return this.allyStunTimer > 0;
  }

  /** Атаки текущей фазы. */
  private get attacks(): BossAttack[] {
    if (this.phase === 2 && this.spec.phase2) return this.spec.phase2;
    return this.spec.phase1;
  }

  /** Броня: 50% вне окна (docs/07 §5); окно — 100%. */
  override takeDamage(n: number): void {
    const dmg = this.inWindow || this.spec.armor === 0 ? n : Math.round(n * this.spec.armor);
    super.takeDamage(dmg);
    // Переключение фазы 2 при 50% HP
    if (this.spec.phase2 && this.phase === 1 && this.state.hp <= this.state.maxHp * 0.5) {
      this.phase = 2;
      this.attackIndex = 0;
      this.phaseState = 'idle';
      this.timer = 0;
    }
  }

  updateAI(dt: number, playerX: number, playerY: number, combatActive: boolean): void {
    if (!this.alive) return;
    if (this.hitFlash > 0) this.hitFlash--;

    // Оглушение от союзника: босс замирает, не атакует и не движется.
    if (this.allyStunTimer > 0) {
      this.allyStunTimer = Math.max(0, this.allyStunTimer - dt);
      this.state.vx = 0;
      this.state.vy = 0;
      this.update(dt);
      return;
    }

    const dx = playerX - this.state.x;
    const dy = playerY - this.state.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.round(dt * FPS); // кадры

    // Активная фаза живёт ровно 1 кадр, затем открывается окно уязвимости.
    if (this.phaseState === 'active') {
      this.phaseState = 'recover';
    } else if (this.phaseState === 'recover') {
      this.timer -= step;
      if (this.timer <= 0) this.phaseState = 'idle';
    }

    // Телеграф: босс замахивается; рывок/таран при этом скользит к игроку.
    if (this.phaseState === 'telegraph') {
      const id = this.currentAttack?.id ?? '';
      const isDash = id.includes('dash') || id === 'charge';
      if (isDash && dist > 1) {
        // рывок сближается во время замаха — угроза читается движением
        this.state.vx = (dx / dist) * this.spec.speed * MOVE_PX * 2;
        this.state.vy = (dy / dist) * this.spec.speed * MOVE_PX * 2;
      } else {
        this.state.vx = 0;
        this.state.vy = 0;
      }
      if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;
      this.timer -= step;
      if (this.timer <= 0) {
        // Проверка дистанции ОБЯЗАТЕЛЬНА для всех атак (docs/16 §4):
        // игрок, отошедший во время замаха, не получает урон.
        // Осколки витрины — зона радиусом 60 px (docs/16 §4.6).
        const range = this.currentAttack?.id === 'glass' ? 60 : ATTACK_RANGE + 8;
        this.activeHit = dist <= range;
        this.phaseState = 'active';
        this.timer = this.currentAttack?.recovery ?? 40;
      }
      this.update(dt);
      return;
    }

    // Окно уязвимости: босс стоит и не двигается.
    if (this.phaseState === 'recover') {
      this.state.vx = 0;
      this.state.vy = 0;
      this.update(dt);
      return;
    }

    // idle: подходим к игроку или начинаем новый замах.
    if (dist > ATTACK_RANGE) {
      if (dist <= AGGRO_RANGE || combatActive) {
        this.state.vx = (dx / dist) * this.spec.speed * MOVE_PX;
        this.state.vy = (dy / dist) * this.spec.speed * MOVE_PX;
        if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;
      } else {
        this.state.vx = 0;
        this.state.vy = 0;
      }
      this.update(dt);
      return;
    }

    this.state.vx = 0;
    this.state.vy = 0;
    this.currentAttack = this.attacks[this.attackIndex % this.attacks.length];
    this.attackIndex++;
    this.timer = this.currentAttack.telegraph;
    this.phaseState = 'telegraph';
    this.activeHit = false;
    this.update(dt);
  }

  /** Урон атаки, если она сейчас активна и попала по дистанции. */
  attackDamage(): number {
    return this.phaseState === 'active' && this.currentAttack && this.activeHit
      ? this.currentAttack.damage
      : 0;
  }

  /** Активная фаза разбития витрины — осколки бьют зоной (docs/16 §4.6). */
  get glassAOE(): boolean {
    return this.phaseState === 'active' && this.currentAttack?.id === 'glass';
  }

  shouldSummon(): boolean {
    if (!this.spec.summon || this.summoned) return false;
    return this.state.hp <= this.state.maxHp * (this.spec.summon.atHpPct / 100);
  }

  markSummoned(): void {
    this.summoned = true;
  }

  /**
   * Оглушение от союзника (напр. бутылка Тимура, docs/02 §3.1): босс
   * замирает на время, сбрасывает текущую атаку (аналог Enemy.stun).
   */
  stunFromAlly(seconds: number): void {
    this.allyStunTimer = Math.max(this.allyStunTimer, seconds);
    this.phaseState = 'idle';
    this.currentAttack = null;
    this.timer = 0;
  }
}

export { ENEMY_DEFS };
