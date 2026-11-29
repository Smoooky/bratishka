import { Courier } from '../entities/Courier';
import type { Actor } from '../entities/Actor';

// --- Константы комбо-физики (docs/07 §13, docs/07 §2) ---

/** Окно ввода следующего удара комбо, кадров. */
export const COMBO_WINDOW = 12;
/** Отмена в уклонение, кадров. */
export const DODGE_CANCEL = 8;
/** i-frames после получения урона, кадров (docs/07 §2) — для ИГРОКА (пережить окружение). */
export const I_FRAMES = 35;
/** i-frames ЦЕЛИ-врага после удара, кадров — короче окна комбо, чтобы серия попадала. */
export const ENEMY_I_FRAMES = 6;
/** Hitstop размахом коробом, кадров (docs/07 §13). */
export const HITSTOP_BOX = 4;

/** Hitstun: лёгкий / тяжёлый, кадров (docs/07 §13). */
export const HITSTUN = { light: 12, heavy: 20 } as const;
/** Knockback, px (docs/07 §3/§13). */
export const KNOCKBACK = { lowKick: 18, box: 28, jumpKick: 12 } as const;

/** Допуск по глубине Y для попадания, px (docs/02 §1). */
export const Y_HIT_RANGE = 12;
/** Высота тела актёра для проверки пересечения по Z (воздушные удары). */
export const ACTOR_HEIGHT = 24;

export type AttackType =
  | 'jab'
  | 'straight'
  | 'lowKick'
  | 'boxSwing'
  | 'jumpKick'
  | 'throwItem';

/** Параметры приёма (docs/07 §3). */
export interface MoveSpec {
  damage: number;
  /** Дальность/радиус, px. */
  range: number;
  /** Длительность в кадрах (0 — нет фиксированной, напр. в воздухе). */
  frames: number;
  /** Замах в кадрах до попадания — телеграф удара (анти-«пулемёт»). */
  windup: number;
  /** Hitstun цели, кадров. */
  hitstun: number;
  /** Knockback цели, px. */
  knockback: number;
  /** Задевает всех в радиусе (иначе — ближайшую цель спереди). */
  aoe: boolean;
  /** Сбивает с ног. */
  knockdown: boolean;
  /** Hitstop, кадров. */
  hitstop: number;
}

/** Приёмы игрока (docs/07 §3). */
export const MOVES: Readonly<Record<AttackType, MoveSpec>> = {
  jab: {
    damage: 12,
    range: 22,
    frames: 10,
    windup: 3,
    hitstun: HITSTUN.light,
    knockback: 0,
    aoe: false,
    knockdown: false,
    hitstop: 2,
  },
  straight: {
    damage: 12,
    range: 22,
    frames: 10,
    windup: 4,
    hitstun: HITSTUN.light,
    // 🔧 docs/16 §1.4: микро-толчок прямого для веса (0 в docs/07)
    knockback: 4,
    aoe: false,
    knockdown: false,
    hitstop: 2,
  },
  lowKick: {
    damage: 20,
    range: 24,
    frames: 14,
    windup: 6,
    hitstun: HITSTUN.heavy,
    knockback: KNOCKBACK.lowKick,
    aoe: false,
    knockdown: false,
    hitstop: 3,
  },
  boxSwing: {
    damage: 28,
    range: 32,
    frames: 22,
    windup: 10,
    hitstun: HITSTUN.heavy,
    knockback: KNOCKBACK.box,
    aoe: true,
    knockdown: true,
    hitstop: HITSTOP_BOX,
  },
  jumpKick: {
    damage: 18,
    range: 24,
    frames: 0,
    windup: 3,
    hitstun: HITSTUN.heavy,
    knockback: KNOCKBACK.jumpKick,
    aoe: false,
    knockdown: false,
    hitstop: 3,
  },
  throwItem: {
    damage: 15,
    range: 60,
    frames: 0,
    windup: 3,
    hitstun: HITSTUN.heavy,
    knockback: 0,
    aoe: false,
    knockdown: true,
    hitstop: 3,
  },
};

/** Порядок приёмов в комбо: 1 — джеб, 2 — прямой, 3 — лоу-кик. */
export const COMBO_MOVES: readonly AttackType[] = ['jab', 'straight', 'lowKick'];

export interface ComboState {
  /** Текущий шаг: 0 — комбо не начато, 1..3 — номер удара. */
  step: number;
  /** Кадры с последнего удара. */
  elapsed: number;
}

/**
 * Продвижение комбо (docs/07 §13): ввод в окне 12 кадров → следующий удар (1..3),
 * иначе серия сбрасывается на 1. Возвращает номер текущего удара.
 */
export function advanceCombo(state: ComboState, elapsedFrames: number): number {
  if (state.step >= 1 && state.step < COMBO_MOVES.length && elapsedFrames <= COMBO_WINDOW) {
    state.step += 1;
  } else {
    state.step = 1;
  }
  return state.step;
}

/** Отмена в уклонение доступна в первые 8 кадров приёма. */
export function canDodgeCancel(elapsedFrames: number): boolean {
  return elapsedFrames <= DODGE_CANCEL;
}

/** Подручный предмет (конус/урна/ящик) — одноразовое метательное оружие (docs/02 §2). */
export type ThrowableKind = 'cone' | 'bin' | 'crate';

export interface ThrowableItem {
  id: string;
  kind: ThrowableKind;
}

/** Результат одного попадания. */
export interface HitResult {
  attackerId: string;
  targetId: string;
  move: AttackType;
  damage: number;
  knockback: number;
  hitstun: number;
  knockdown: boolean;
  hitstop: number;
  /** Кадры hit-flash цели (docs/16 §1.3). */
  flashFrames: number;
  /** Цвет hit-flash: белый — лёгкий, красный — тяжёлый. */
  flashColor: string;
}

/** Цвета hit-flash (docs/16 §1.3). */
export const FLASH_LIGHT = '#ffffff';
export const FLASH_HEAVY = '#ff4757';

/** Лёгкие удары — их блокирует щит ППС/телохранителя (docs/16 §3.5). */
export const LIGHT_MOVES: readonly AttackType[] = ['jab', 'straight', 'lowKick'];

/** Типы боевых событий для интегратора (тряска/частицы). */
export type CombatEventType = 'hit' | 'hitstop' | 'knockdown' | 'block';

/** Событие боя: координаты — позиция цели. */
export interface CombatEvent {
  type: CombatEventType;
  x: number;
  y: number;
}

interface Timers {
  invulnerable: number;
  hitstun: number;
}

/**
 * CombatSystem (T2-04…T2-08): разрешение попаданий с учётом глубины Y, высоты Z,
 * дистанции X, i-frames, hitstun/knockback/hitstop.
 */
export class CombatSystem {
  private readonly timers = new Map<string, Timers>();
  private readonly onEvent?: (ev: CombatEvent) => void;

  /** @param onEvent — колбэк боевых событий (тряска/частицы), опционально. */
  constructor(onEvent?: (ev: CombatEvent) => void) {
    this.onEvent = onEvent;
  }

  private getTimers(id: string): Timers {
    let t = this.timers.get(id);
    if (!t) {
      t = { invulnerable: 0, hitstun: 0 };
      this.timers.set(id, t);
    }
    return t;
  }

  isInvulnerable(id: string): boolean {
    return (this.timers.get(id)?.invulnerable ?? 0) > 0;
  }

  /** Дать неуязвимость (в кадрах) — например, i-frames игроку после урона. */
  setInvulnerable(id: string, frames: number): void {
    const t = this.getTimers(id);
    t.invulnerable = Math.max(t.invulnerable, frames);
  }

  /** Один кадр симуляции — убывание i-frames и hitstun. */
  tick(frames = 1): void {
    for (const t of this.timers.values()) {
      t.invulnerable = Math.max(0, t.invulnerable - frames);
      t.hitstun = Math.max(0, t.hitstun - frames);
    }
  }

  /**
   * Разрешение удара. Условия попадания:
   * - глубина |Δy| ≤ 12;
   * - Z: наземный удар по наземному либо пересечение диапазонов [z, z+h];
   * - дистанция X ≤ range (спереди для одиночных, по радиусу для AOE);
   * - цель жива, не сам атакующий и не в i-frames.
   * AOE бьёт всех, одиночный — ближайшую цель. Возвращает список попаданий.
   */
  resolve(attacker: Actor, targets: Actor[], move: AttackType = 'jab'): HitResult[] {
    const spec = MOVES[move];
    const hits: HitResult[] = [];

    const candidates = targets
      .filter((t) => this.isHittable(attacker, t, spec))
      .sort((a, b) => Math.abs(a.state.x - attacker.state.x) - Math.abs(b.state.x - attacker.state.x));

    for (const target of candidates) {
      hits.push(this.applyHit(attacker, target, spec, move));
      if (!spec.aoe) break; // одиночный удар — только ближайшая цель
    }
    return hits;
  }

  private isHittable(attacker: Actor, target: Actor, spec: MoveSpec): boolean {
    if (target === attacker || !target.alive) return false;
    if ((target as { defeated?: boolean }).defeated) return false; // побеждённый бежит
    if (this.isInvulnerable(target.id)) return false;

    // глубина Y (docs/02 §1)
    if (Math.abs(attacker.state.y - target.state.y) > Y_HIT_RANGE) return false;

    // высота Z
    if (!this.zHits(attacker, target)) return false;

    const dx = target.state.x - attacker.state.x;
    // одиночный удар — только спереди по facing
    if (!spec.aoe && dx * attacker.state.facing < 0) return false;
    // дистанция
    if (Math.abs(dx) > spec.range) return false;

    return true;
  }

  private zHits(attacker: Actor, target: Actor): boolean {
    if (attacker.state.z <= 0 && target.state.z <= 0) return true; // наземный по наземному
    const aLo = attacker.state.z;
    const aHi = attacker.state.z + ACTOR_HEIGHT;
    const tLo = target.state.z;
    const tHi = target.state.z + ACTOR_HEIGHT;
    return aLo <= tHi && tLo <= aHi; // пересечение диапазонов по Z
  }

  private applyHit(
    attacker: Actor,
    target: Actor,
    spec: MoveSpec,
    move: AttackType,
  ): HitResult {
    // Щит ППС/телохранителя блокирует лёгкие удары (docs/16 §3.5);
    // короб/прыжок/бросок пробивают. Урон 0, звук щита — событием 'block'.
    const shield = (target as { shieldBlocked?: boolean }).shieldBlocked === true;
    if (shield && LIGHT_MOVES.includes(move)) {
      this.onEvent?.({ type: 'block', x: target.state.x, y: target.state.y });
      this.getTimers(target.id).invulnerable = ENEMY_I_FRAMES;
      return {
        attackerId: attacker.id,
        targetId: target.id,
        move,
        damage: 0,
        knockback: 0,
        hitstun: 0,
        knockdown: false,
        hitstop: 0,
        flashFrames: 2,
        flashColor: FLASH_LIGHT,
      };
    }

    // Множитель урона атакующего. Голод НЕ штрафует урон (дизайн-ревью §16);
    // задел под «Ярость» (+25%) — через Courier.damageMultiplier.
    const mult = attacker instanceof Courier ? attacker.damageMultiplier : 1;
    const damage = Math.round(spec.damage * mult);

    target.takeDamage(damage);

    // hit-flash: тяжёлые — красный 2 кадра, лёгкие — белый 3 кадра (docs/16 §1.3)
    const heavy = move === 'lowKick' || move === 'boxSwing' || move === 'jumpKick' || move === 'throwItem';
    const flashFrames = heavy ? 2 : 3;
    const flashColor = heavy ? FLASH_HEAVY : FLASH_LIGHT;

    // событие попадания в точке контакта (до отброса)
    this.onEvent?.({ type: 'hit', x: target.state.x, y: target.state.y });

    // отброс: AOE — от центра, одиночный — по facing
    if (spec.knockback > 0) {
      const dir = spec.aoe
        ? (target.state.x >= attacker.state.x ? 1 : -1)
        : attacker.state.facing;
      target.state.x += dir * spec.knockback;
    }

    const t = this.getTimers(target.id);
    t.invulnerable = ENEMY_I_FRAMES;
    t.hitstun = spec.hitstun;

    // события сбивания с ног и hitstop — по финальной позиции цели
    if (spec.knockdown) {
      this.onEvent?.({ type: 'knockdown', x: target.state.x, y: target.state.y });
    }
    if (spec.hitstop > 0) {
      this.onEvent?.({ type: 'hitstop', x: target.state.x, y: target.state.y });
    }

    return {
      attackerId: attacker.id,
      targetId: target.id,
      move,
      damage,
      knockback: spec.knockback,
      hitstun: spec.hitstun,
      knockdown: spec.knockdown,
      hitstop: spec.hitstop,
      flashFrames,
      flashColor,
    };
  }
}
