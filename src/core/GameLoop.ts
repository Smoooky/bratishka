/** Фиксированный шаг физики (docs/04 §5): 60 TPS, accumulator, интерполяция рендера. */

export interface GameLoopOptions {
  tick: (dt: number) => void;
  render: (alpha: number) => void;
  /** Длительность шага в секундах. */
  fixedStep?: number;
  /** Максимум шагов за кадр (защита от спирали смерти). */
  maxStepsPerFrame?: number;
}

export class GameLoop {
  private tick: (dt: number) => void;
  private render: (alpha: number) => void;
  private readonly step: number;
  private readonly maxSteps: number;

  private acc = 0;
  private rafId: number | null = null;
  private last = 0;

  constructor(opts: GameLoopOptions) {
    this.tick = opts.tick;
    this.render = opts.render;
    this.step = opts.fixedStep ?? 1 / 60;
    this.maxSteps = opts.maxStepsPerFrame ?? 5;
  }

  /** Продвигает симуляцию на dtSeconds. Возвращает число выполненных тиков. */
  advance(dtSeconds: number): number {
    if (dtSeconds < 0) return 0;
    this.acc += dtSeconds;
    let steps = 0;
    while (this.acc >= this.step && steps < this.maxSteps) {
      this.tick(this.step);
      this.acc -= this.step;
      steps++;
    }
    if (steps >= this.maxSteps) this.acc = 0; // сбрасываем долг при «спирали смерти»
    this.render(this.acc / this.step);
    return steps;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.last = performance.now();
    this.acc = 0;
    const loop = (now: number): void => {
      let frame = (now - this.last) / 1000;
      this.last = now;
      if (frame > 0.25) frame = 0.25; // возврат после фоновой вкладки
      this.advance(frame);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }
}
