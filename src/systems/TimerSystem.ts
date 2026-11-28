import type { EventBus } from '../contracts/events';
import type { SaveState } from '../contracts/save-state';

/** 1 игровая минута = 30 реальных секунд (docs/07 §10). */
const SECONDS_PER_GAME_MINUTE = 30;
/** Провал: 00:00 до победы над Бергманом (docs/06 §2.3). */
const FAIL_MINUTES = 1440;

/**
 * TimerSystem (T3-07): игровой таймер 22:35 → 00:00.
 * Время живёт в сейве (timeMinutes, целые минуты); дробный остаток копится внутри.
 * Пауза — на диалогах/кат-сценах/меню (docs/07 §10).
 */
export class TimerSystem {
  private running = false;
  private timeFloat = 0;
  private failEmitted = false;

  constructor(private readonly bus: EventBus) {}

  get isRunning(): boolean {
    return this.running;
  }

  /** Запустить/перезапустить отсчёт от timeMinutes (например, после actTransition). */
  start(timeMinutes: number): void {
    this.timeFloat = timeMinutes;
    this.running = true;
    this.failEmitted = false;
  }

  pause(): void {
    this.running = false;
  }

  resume(): void {
    this.running = true;
  }

  /** Накопить игровые минуты; не running → сейв без изменений. */
  tick(save: SaveState, dtSeconds: number): SaveState {
    if (!this.running) return save;
    this.timeFloat += dtSeconds / SECONDS_PER_GAME_MINUTE;
    const whole = Math.floor(this.timeFloat);
    if (whole === save.timeMinutes) return save;
    return { ...save, timeMinutes: whole };
  }

  /** Провал по таймеру: >= 1440 и босс не побеждён. Событие — один раз. */
  checkFail(save: SaveState, bossDefeated: boolean): boolean {
    const failed = save.timeMinutes >= FAIL_MINUTES && !bossDefeated;
    if (failed && !this.failEmitted) {
      this.failEmitted = true;
      this.bus.emit('timer:fail', {});
    }
    return failed;
  }
}
