import { describe, expect, it } from 'vitest';
import { computeAnimFrame } from '../../src/gfx/atlas';
import { COURIER_SHEET } from '../../src/gfx/sprites/sheets';
import { resolveFootstep, stepSfx, STEP_FRAMES } from '../../src/systems/Footsteps';

/** Кадр Курьера в рендере: main.ts передаёт `this.time * 6`. */
function col(pose: 'walk' | 'run', time: number): number {
  return computeAnimFrame(COURIER_SHEET.anims[pose], time * 6);
}

describe('Footsteps (синхронизация звука с постановкой стопы)', () => {
  it('кадры постановки стопы — 1 и 3', () => {
    expect([...STEP_FRAMES]).toEqual([1, 3]);
  });

  it('звук один раз за цикл на 4-кадровой анимации', () => {
    const anim = COURIER_SHEET.anims.walk;
    expect(anim.frames).toBe(4);
    let last = -1;
    const hits: number[] = [];
    for (let f = 0; f < 120; f++) {
      const c = computeAnimFrame(anim, (f / 60) * 6);
      const r = resolveFootstep({ pose: 'walk', col: c, grounded: true, lastStepFrame: last });
      if (r.step) hits.push(r.lastStepFrame);
      last = r.lastStepFrame;
    }
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((c) => c === 1 || c === 3)).toBe(true);
    // walk 1 fps: цикл 4 с, два шага за цикл → 6 шагов за 2 с (тик 6/с)
    expect(hits.length).toBe(6);
  });

  it('повторный тик с тем же кадром не дублирует шаг', () => {
    let last = resolveFootstep({ pose: 'walk', col: 0, grounded: true, lastStepFrame: -1 }).lastStepFrame;
    const a = resolveFootstep({ pose: 'walk', col: 1, grounded: true, lastStepFrame: last });
    expect(a.step).toBe(true);
    last = a.lastStepFrame;
    const b = resolveFootstep({ pose: 'walk', col: 1, grounded: true, lastStepFrame: last });
    expect(b.step).toBe(false);
  });

  it('в воздухе и в чужих позах сбрасывает кадр и молчит', () => {
    expect(resolveFootstep({ pose: 'walk', col: 1, grounded: false, lastStepFrame: 0 })).toEqual({
      step: false,
      lastStepFrame: -1,
    });
    expect(resolveFootstep({ pose: null, col: 1, grounded: true, lastStepFrame: 0 })).toEqual({
      step: false,
      lastStepFrame: -1,
    });
  });

  it('бег звучит плотнее ходьбы', () => {
    expect(stepSfx('run')).toBe('step_run');
    expect(stepSfx('walk')).toBe('step');
  });

  it('бег чаще шагает, чем ходьба', () => {
    const count = (pose: 'walk' | 'run'): number => {
      let last = -1;
      let n = 0;
      for (let f = 0; f < 120; f++) {
        const r = resolveFootstep({ pose, col: col(pose, f / 60), grounded: true, lastStepFrame: last });
        if (r.step) n++;
        last = r.lastStepFrame;
      }
      return n;
    };
    expect(count('run')).toBeGreaterThan(count('walk'));
  });
});
