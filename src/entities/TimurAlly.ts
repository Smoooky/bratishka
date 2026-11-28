import { Actor } from './Actor';

/** Интервал броска бутылки, сек (docs/07 §5). */
export const TIMUR_THROW_INTERVAL = 8;

/**
 * Тимур-союзник (docs/01 Акт VI, docs/02 §3.1): держит охрану и
 * раз в ~8 сек бросает бутылку, станя Бергмана.
 */
export class TimurAlly extends Actor {
  private throwTimer = TIMUR_THROW_INTERVAL;

  constructor(x: number, y: number) {
    super({ id: 'timur', kind: 'ally', x, y, hp: Number.POSITIVE_INFINITY, anim: 'idle' });
  }

  updateAI(dt: number): boolean {
    this.throwTimer -= dt;
    if (this.throwTimer <= 0) {
      this.throwTimer = TIMUR_THROW_INTERVAL;
      return true; // бросок бутылки
    }
    return false;
  }
}
