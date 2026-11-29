import { Actor } from './Actor';
import { ENEMY_DEFS, type EnemyType } from './enemyDefs';

export type EnemyState = 'patrol' | 'aggro' | 'attack' | 'hitstun' | 'down';

/** Фаза атаки: замах → активный кадр → восстановление (docs/16 §3). */
export type EnemyAttackPhase = 'none' | 'windup' | 'active' | 'recover';

export const AGGRO_RANGE = 180;
export const ATTACK_RANGE = 24;
export const PX_PER_FRAME = 40; // px/сек (замедлено к реалистичной)

/** ППС/ОМОН: держит дистанцию и бьёт издалека (docs/07 §4). */
export const PPS_STANDOFF_RANGE = 30;
/** Карманник: радиус контакта для кражи, px (docs/02 §3). */
export const PICKPOCKET_CONTACT_RANGE = 30;
/** Карманник: время побега после контакта, сек. */
export const PICKPOCKET_FLEE_TIME = 2;
/** Бригадир: super-armor на лёгкие удары (hitstun < 0.3 сек). */
export const BRIGADIER_SUPER_ARMOR = 0.3;

/** Телеграф атаки по архетипу, кадров @60fps (docs/16 §3). */
export const TELEGRAPH_FRAMES: Record<EnemyType, number> = {
  GOPNIK: 12,
  DRUNK: 16,
  PICKPOCKET: 0,
  COLLECTOR: 14,
  PPS: 14,
  CLUB_GUARD: 12,
  BRIGADIER: 16,
};

/** Восстановление после атаки, кадров @60fps. */
export const RECOVERY_FRAMES: Record<EnemyType, number> = {
  GOPNIK: 18,
  DRUNK: 22,
  PICKPOCKET: 0,
  COLLECTOR: 20,
  PPS: 20,
  CLUB_GUARD: 18,
  BRIGADIER: 24,
};

/** Дальность атаки по архетипу, px (дубинка/щит — длиннее кулака). */
const ATTACK_RANGES: Partial<Record<EnemyType, number>> = {
  PPS: PPS_STANDOFF_RANGE,
  BRIGADIER: 30,
  CLUB_GUARD: 26,
};

/** Фланкер COLLECTOR заходит за спину на этом расстоянии, px (docs/16 §3.4). */
export const COLLECTOR_FLANK_DIST = 40;
/** CLUB_GUARD смещается по Y между атаками, px/сек (docs/16 §3.6). */
const CLUB_GUARD_DODGE_TIME = 0.2;

const FPS = 60;

/** Промежуточная фаза падения перед лежачей позой, сек (~100 мс). */
export const FALL_TIME = 0.1;
/** Мёртвая зона X: при почти вертикальном сближении лицо не дёргается. */
const FACING_DEADZONE = 2;

/**
 * Враг (docs/02 §3, docs/07 §4, docs/16 §3): патруль → агро → телеграф →
 * активный кадр → восстановление. Архетипы различаются поведением:
 * коллектор фланкирует, ППС держит дистанцию, охрана уклоняется по Y,
 * карманник крадёт, бригадир игнорирует лёгкий hitstun.
 */
export class Enemy extends Actor {
  readonly type: EnemyType;
  aiState: EnemyState = 'patrol';
  /** Фаза текущей атаки (docs/16 §3). */
  attackPhase: EnemyAttackPhase = 'none';
  /** ППС/ОМОН: блокирует лёгкие удары щитом. */
  shieldBlocked: boolean;
  /** Карманник: контакт = попытка кражи. */
  stealOnContact: boolean;
  /** Сбит с ног насовсем (лежит: 'knockdown'/'dead'). */
  knockedDown = false;
  /** Фаза падения: подсечка/сбивание — поза 'hurt' проседает, затем ложится. */
  falling = false;
  /** Побеждён: бежит прочь, а не исчезает (docs/16 §3). */
  defeated = false;
  /** Паническое бегство (пьяница Акта 0): уязвим, но не атакует; сбит — падает насовсем. */
  fleeing = false;
  /** Горизонтальное направление бегства (1 — вправо, -1 — влево). */
  fleeDir: 1 | -1 = 1;
  /** Добит на улице: тело лежит на снегу до конца акта, дроп уже выдан. */
  wasBeaten = false;
  /** Дроп денег уже выдан. */
  paidOut = false;
  /** Пьяница уже пережил первый нокдаун и сбежал (один раз на акт). */
  drunkScareDone = false;
  /** Сбежал далеко за экран и тихо деактивирован. */
  escaped = false;
  /** Кадры hit-flash и его цвет (docs/16 §1.3). */
  hitFlash = 0;
  hitFlashColor = '#ffffff';

  private attackTimer = 0;
  private hitstunTimer = 0;
  /** Таймер текущей фазы атаки, сек. */
  private phaseTimer = 0;
  /** Попала ли активная атака (проверка дистанции на active-кадре). */
  private activeHit = false;
  /** Карманник: время отскока от игрока после контакта. */
  private fleeTimer = 0;
  /** CLUB_GUARD: смещение по Y между атаками. */
  private yDodgeTimer = 0;
  private yDodgeDir = 1;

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

  /** Виден ли замах (для красного маркера в рендере). */
  get telegraphing(): boolean {
    return this.aiState === 'attack' && this.attackPhase === 'windup';
  }

  private get attackRange(): number {
    return ATTACK_RANGES[this.type] ?? ATTACK_RANGE;
  }

  /** Поведение: агро при близости или активном бое, телеграф → атака. */
  updateAI(dt: number, playerX: number, playerY: number, combatActive: boolean, playerFacing = 1): void {
    if (this.hitFlash > 0) this.hitFlash--;

    // лежащее тело (нокаут/смерть) — лежит на снегу до конца акта, не исчезает
    if (!this.alive) {
      this.hitstunTimer = 0;
      this.falling = false;
      this.knockedDown = true;
      this.aiState = 'hitstun';
      this.state.vx = 0;
      this.state.vy = 0;
      return;
    }

    // добитый враг доигрывает падение (hurt → dead), а потом замирает
    if (this.hitstunTimer > 0 || this.falling) {
      this.hitstunTimer = Math.max(0, this.hitstunTimer - dt);
      // промежуточная фаза падения кончилась — тело ложится (knockdown/dead)
      if (this.falling && this.hitstunTimer <= FALL_TIME) {
        // падение доиграно: живой встаёт, мёртвый остаётся лежать
        this.falling = false;
        if (this.state.hp <= 0) {
          this.alive = false;
          this.knockedDown = true;
          this.state.vx = 0;
          this.state.vy = 0;
          return;
        }
      }
      // конец стоячего стана — живой возвращается в бой
      if (this.hitstunTimer <= 0) {
        this.falling = false;
        this.knockedDown = false;
      }
      this.aiState = 'hitstun';
      this.cancelAttack();
      this.state.vx = 0;
      this.state.vy = 0;
      this.update(dt);
      return;
    }
    this.knockedDown = false;

    // побеждён — разворачивается и уходит к краю улицы, не атакует
    if (this.defeated) {
      this.aiState = 'aggro';
      this.state.vx = this.state.facing * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
      this.state.vy = 0;
      this.update(dt);
      return;
    }

    // паническое бегство: смотрит по ходу, ковыляет к краю, но остаётся уязвимым
    if (this.fleeing) {
      this.aiState = 'aggro';
      this.state.facing = this.fleeDir;
      this.state.vx = this.fleeDir * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
      this.state.vy = 0;
      this.attackTimer = Math.max(0, this.attackTimer - dt);
      this.phaseTimer = Math.max(0, this.phaseTimer - dt);
      this.update(dt);
      return;
    }

    const dx = playerX - this.state.x;
    const dy = playerY - this.state.y;
    const dist = Math.hypot(dx, dy);

    // Карманник не дерётся: контакт → кража + отскок от игрока.
    if (this.type === 'PICKPOCKET') {
      this.updatePickpocket(dt, dx, dy, dist);
      this.update(dt);
      return;
    }

    // Идёт атака — доводим её до конца (без движения).
    if (this.attackPhase !== 'none') {
      this.updateAttack(dt, dist, playerX);
      this.update(dt);
      return;
    }

    // ППС/бригадир/охрана бьют с чуть большей дистанции.
    const attackRange = this.attackRange;

    if (dist <= AGGRO_RANGE || combatActive) {
      this.facePlayer(playerX);

      // COLLECTOR — фланкер: заходит за спину игрока (docs/16 §3.4).
      if (this.type === 'COLLECTOR' && dist > attackRange) {
        const behindX = playerX - playerFacing * COLLECTOR_FLANK_DIST;
        const atBehind = Math.abs(this.state.x - behindX) < 10;
        if (!atBehind) {
          this.aiState = 'aggro';
          this.moveToward(behindX, playerY);
          this.update(dt);
          return;
        }
      }

      // CLUB_GUARD — уклоняется по Y между атаками (docs/16 §3.6).
      if (this.type === 'CLUB_GUARD' && this.yDodgeTimer > 0) {
        this.yDodgeTimer = Math.max(0, this.yDodgeTimer - dt);
        this.aiState = 'aggro';
        this.state.vx = 0;
        this.state.vy = this.yDodgeDir * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
        this.update(dt);
        return;
      }

      if (dist > attackRange) {
        this.aiState = 'aggro';
        this.moveToward(playerX, playerY);
      } else {
        this.state.vx = 0;
        this.state.vy = 0;
        if (this.attackTimer <= 0) {
          this.beginAttack();
        } else {
          this.aiState = 'aggro';
        }
      }
    } else {
      this.aiState = 'patrol';
      this.state.vx = 0;
      this.state.vy = 0;
    }

    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.update(dt);
  }

  /** В бою лицо всегда к игроку: отступления боком/спиной не бывает. */
  private facePlayer(playerX: number): void {
    const dx = playerX - this.state.x;
    if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;
  }

  private moveToward(tx: number, ty: number): void {
    const dx = tx - this.state.x;
    const dy = ty - this.state.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
    this.state.vx = (dx / d) * speed;
    this.state.vy = (dy / d) * speed;
    // лицо — к цели (игроку), даже если пятимся: спиной не отступаем
    if (Math.abs(dx) > FACING_DEADZONE) this.state.facing = dx > 0 ? 1 : -1;
  }

  /** Начать замах: движение стоп, таймер телеграфа. */
  private beginAttack(): void {
    this.aiState = 'attack';
    this.attackPhase = 'windup';
    this.phaseTimer = TELEGRAPH_FRAMES[this.type] / FPS;
    this.activeHit = false;
    this.state.vx = 0;
    this.state.vy = 0;
  }

  /**
   * Конечный автомат атаки (docs/16 §3): windup → active (1 кадр, проверка
   * дистанции) → recover. Промах по дистанции на active = урона нет.
   */
  private updateAttack(dt: number, dist: number, playerX: number): void {
    this.state.vx = 0;
    this.state.vy = 0;
    this.aiState = 'attack';
    if (playerX !== this.state.x) this.state.facing = playerX > this.state.x ? 1 : -1;

    if (this.attackPhase === 'windup') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        // активный кадр: пересчитываем дистанцию — отошёл, значит промах
        this.attackPhase = 'active';
        this.activeHit = dist <= this.attackRange + 8;
        this.phaseTimer = 1 / FPS;
      }
    } else if (this.attackPhase === 'active') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.attackPhase = 'recover';
        this.phaseTimer = RECOVERY_FRAMES[this.type] / FPS;
      }
    } else if (this.attackPhase === 'recover') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.attackPhase = 'none';
        this.activeHit = false;
        this.attackTimer = ENEMY_DEFS[this.type].cooldown;
        // охрана после серии уходит с линии атаки
        if (this.type === 'CLUB_GUARD') {
          this.yDodgeTimer = CLUB_GUARD_DODGE_TIME;
          this.yDodgeDir = this.yDodgeDir === 1 ? -1 : 1;
        }
      }
    }
  }

  private cancelAttack(): void {
    this.attackPhase = 'none';
    this.activeHit = false;
    this.phaseTimer = 0;
  }

  /** Карманник: не дерётся, при контакте крадёт и отскакивает от игрока. */
  private updatePickpocket(dt: number, dx: number, dy: number, dist: number): void {
    // Уже убегает — сохраняем отскок до истечения таймера.
    if (this.fleeTimer > 0) {
      this.fleeTimer = Math.max(0, this.fleeTimer - dt);
      this.aiState = 'aggro';
      return;
    }

    // Контакт с игроком: кража + отскок от игрока на 2 сек (×2 скорости).
    if (dist <= PICKPOCKET_CONTACT_RANGE) {
      this.stealOnContact = true;
      this.fleeTimer = PICKPOCKET_FLEE_TIME;
      const nx = dist > 0 ? dx / dist : (this.state.facing === 1 ? -1 : 1);
      const ny = dist > 0 ? dy / dist : 0;
      const speed = ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
      this.state.vx = -nx * speed * 2;
      this.state.vy = -ny * speed * 2;
      // убегает спиной вперёд: лицо остаётся к игроку
      if (dx !== 0) this.state.facing = dx > 0 ? 1 : -1;
      this.aiState = 'aggro';
      return;
    }

    // Вне контакта — не дерётся, просто стоит.
    this.aiState = 'patrol';
    this.state.vx = 0;
    this.state.vy = 0;
  }

  /** Урон атаки, если сейчас активный кадр И цель была в дистанции. */
  attackDamage(): number {
    return this.aiState === 'attack' && this.attackPhase === 'active' && this.activeHit ? this.damage : 0;
  }

  stun(seconds: number): void {
    // добитый враг лежит насовсем — удары его больше не поднимают
    if (!this.alive) return;
    // Бригадир: super-armor на лёгкие удары — игнорирует hitstun < 0.3 сек.
    if (this.type === 'BRIGADIER' && !this.fleeing && seconds < BRIGADIER_SUPER_ARMOR) return;
    this.hitstunTimer = Math.max(this.hitstunTimer, seconds);
    this.falling = false;
    this.knockedDown = false;
    this.cancelAttack();
  }

  /**
   * Сбить с ног: сначала 100 мс падения (поза 'hurt' проседает),
   * затем лежит ~1 сек в позе 'knockdown' ('dead', если hp <= 0).
   */
  knockDown(duration = 1.0): void {
    // hp <= 0 — финальный нокаут: короткое падение и лежит до конца акта
    if (this.state.hp <= 0) {
      this.alive = false;
      this.fleeing = false;
      this.defeated = false; // тело не «убегает», а лежит
    }
    this.falling = true;
    // мёртвый: короткая фаза падения и лежит до конца акта (таймер не держит)
    this.hitstunTimer = this.alive ? Math.max(this.hitstunTimer, duration + FALL_TIME) : FALL_TIME;
    this.knockedDown = false;
    this.cancelAttack();
  }

  /** Паническое бегство: разворот к ближайшему краю улицы, без атак, но уязвим. */
  flee(fromX: number): void {
    if (!this.alive || this.defeated) return;
    this.fleeing = true;
    this.fleeDir = this.state.x >= fromX ? 1 : -1;
    this.defeated = false;
    this.knockedDown = false;
    this.falling = false;
    this.cancelAttack();
    this.state.facing = this.fleeDir;
    this.state.vx = this.fleeDir * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
    this.state.vy = 0;
  }

  /** В бегстве игрок вплотную и враг на ногах — можно наподдать ещё раз. */
  get catchable(): boolean {
    return this.fleeing && this.alive && !this.knockedDown;
  }

  /**
   * Побеждён: вместо исчезновения — бежит прочь; возвращает дроп денег.
   * После вызова враг остаётся «живым» для анимации, но не бьёт и не получает урон.
   */
  defeat(): number {
    if (this.defeated) return 0;
    this.defeated = true;
    this.fleeing = false; // тело не убегает: разворачивается и уходит пешком
    this.alive = this.wasBeaten ? false : true; // добитый на улице остаётся лежать
    this.state.hp = this.state.maxHp; // остаётся «живым», чтобы его можно было догнать и бить
    this.knockedDown = false;
    this.falling = false;
    this.hitFlash = 0;
    this.cancelAttack();
    this.state.facing = this.state.facing === 1 ? -1 : 1; // разворачивается и бежит
    this.state.vx = this.state.facing * ENEMY_DEFS[this.type].speed * PX_PER_FRAME;
    this.state.vy = 0;
    const [min, max] = this.dropRange;
    return min + Math.floor(Math.random() * (max - min + 1));
  }
}
