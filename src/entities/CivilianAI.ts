import { Actor } from './Actor';

export type CivilianState = 'walk' | 'idle' | 'panic' | 'down';
/** Тип прохожего: обычный / стоит и болтает / гуляет с собакой. */
export type CivilianKind = 'walker' | 'chat' | 'dog';

const WALK_SPEED = 0.4; // px/кадр
const PANIC_SPEED = 1.2;
const PX_PER_FRAME = 60;

/** Прохожий (docs/02 §6): гуляет, паникует при бое, при конфликте — дерётся или убегает. */
export class Civilian extends Actor {
  aiState: CivilianState = 'walk';
  /** Тип прохожего (болтающий стоит на месте, собачник гуляет с собакой). */
  role: CivilianKind;
  /** Агрессивен после конфликта: гонится за игроком и бьёт. */
  hostile = false;
  /** Кадры hit-flash и его цвет (как у врагов). */
  hitFlash = 0;
  hitFlashColor = '#ffffff';
  /** Кадры «толкнули»: прохожий отшатывается (игру не блокирует). */
  shoveTimer = 0;
  private dir: 1 | -1;
  private attackCooldown = 0;

  constructor(id: string, x: number, y: number, dir: 1 | -1 = 1, role: CivilianKind = 'walker') {
    super({ id, kind: 'civilian', x, y, hp: 1, anim: 'walk' });
    this.dir = dir;
    this.role = role;
    this.state.facing = dir;
  }

  /** Паника при активном бое рядом; болтающие стоят, остальные гуляют. */
  updateAI(dt: number, combatNear: boolean): void {
    if (!this.alive || this.aiState === 'down') return;
    if (this.hitFlash > 0) this.hitFlash--;
    if (this.shoveTimer > 0) {
      // отшатывается от толчка, скорость затухает
      this.shoveTimer--;
      this.state.vx *= 0.82;
      this.state.vy = 0;
      this.update(dt);
      return;
    }
    if (combatNear) {
      this.aiState = 'panic';
      this.state.vx = -this.dir * PANIC_SPEED * PX_PER_FRAME;
      this.state.vy = 0;
      this.state.facing = this.state.vx >= 0 ? 1 : -1; // бежит туда, куда смотрит
    } else if (this.role === 'chat') {
      this.aiState = 'idle';
      this.state.vx = 0;
      this.state.vy = 0; // остаётся лицом к собеседнику
    } else {
      this.aiState = 'walk';
      this.state.vx = this.dir * WALK_SPEED * PX_PER_FRAME;
      this.state.vy = 0;
      this.state.facing = this.state.vx >= 0 ? 1 : -1;
    }
    this.update(dt);
  }

  /** Игрок толкнул на бегу: отшатнуться назад и посмотреть на обидчика. */
  shove(pushDir: number): void {
    if (!this.alive || this.aiState === 'down') return;
    this.shoveTimer = 12;
    this.state.vx = pushDir * 110;
    this.state.vy = 0;
    this.state.facing = pushDir > 0 ? -1 : 1;
  }

  /** Убегает от игрока (после «сражаться», если прохожий решил не драться). */
  flee(): void {
    if (!this.alive) return;
    this.aiState = 'panic';
    this.state.vx = -this.dir * PANIC_SPEED * PX_PER_FRAME;
    this.state.vy = 0;
    this.state.facing = this.state.vx >= 0 ? 1 : -1;
  }

  /** Прохожий лезет в драку: получает HP и урон — настоящий бой, не нокаут. */
  becomeHostile(): void {
    this.hostile = true;
    this.state.hp = 30;
    this.state.maxHp = 30;
  }

  /**
   * Агрессивное поведение: преследует игрока, бьёт при контакте.
   * Возвращает true, когда атака готова (кулдаун ~1.2 c).
   */
  updateHostile(dt: number, playerX: number, playerY: number): boolean {
    if (!this.alive || this.aiState === 'down') return false;
    if (this.hitFlash > 0) this.hitFlash--;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const dx = playerX - this.state.x;
    const dy = playerY - this.state.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > 14) {
      this.state.vx = (dx / dist) * PANIC_SPEED * PX_PER_FRAME;
      this.state.vy = (dy / dist) * PANIC_SPEED * PX_PER_FRAME;
      this.state.facing = dx >= 0 ? 1 : -1;
    } else {
      this.state.vx = 0;
      this.state.vy = 0;
      if (this.attackCooldown <= 0) {
        this.attackCooldown = 1.2;
        return true;
      }
    }
    this.update(dt);
    return false;
  }

  /** Удар: падение + дроп денег (docs/02 §6.2). */
  knock(): number {
    this.aiState = 'down';
    this.state.vx = 0;
    this.state.vy = 0;
    this.alive = false;
    return 2000 + Math.floor(Math.random() * 3001); // 2000..5000
  }

  /** Разворот у края уровня, чтобы не уходить за экран. */
  bounce(minX: number, maxX: number): void {
    if (this.state.x < minX) {
      this.dir = 1;
      this.state.facing = 1;
    } else if (this.state.x > maxX) {
      this.dir = -1;
      this.state.facing = -1;
    }
  }
}
