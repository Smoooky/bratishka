import { describe, expect, it } from 'vitest';
import {
  breathMouth,
  breathPhase,
  drawBreath,
  hasReflections,
  isFrostyAct,
  neonIntensity,
  neonLights,
  renderAtmosphere,
  resetAtmosphereCache,
  warmLights,
  withAlpha,
  type BreathActor,
} from '../../src/gfx/atmosphere';
import { isStreetAct } from '../../src/gfx/palette';

describe('Атмосфера: морозные акты', () => {
  it('пар изо рта только на улице/набережной (0,1,3,4,5)', () => {
    expect([0, 1, 3, 4, 5].every(isFrostyAct)).toBe(true);
    expect(isFrostyAct(2)).toBe(false); // метро
    expect(isFrostyAct(6)).toBe(false); // пентхаус
  });

  it('отражения на улицах и набережной (V), не в метро', () => {
    for (const act of [0, 1, 3, 4, 5]) expect(hasReflections(act)).toBe(true);
    expect(hasReflections(2)).toBe(false);
    expect(isStreetAct(5)).toBe(false);
  });

  it('неон сильнее в центре (III–VI), чем на окраинах', () => {
    for (const act of [3, 4, 5, 6]) expect(neonIntensity(act)).toBeGreaterThan(neonIntensity(1));
    expect(neonIntensity(6)).toBe(1);
  });

  it('withAlpha даёт валидный rgba с клампом дробной части', () => {
    expect(withAlpha('#ffb84d', 0.1234)).toBe('rgba(255,184,77,0.123)');
  });
});

describe('Атмосфера: детерминированность', () => {
  it('источники света стабильны между кадрами при том же времени', () => {
    resetAtmosphereCache();
    expect(warmLights(300, 3, 4000, 1.5)).toEqual(warmLights(300, 3, 4000, 1.5));
    expect(neonLights(300, 4, 1.5)).toEqual(neonLights(300, 4, 1.5));
  });

  it('свет привязан к миру: сдвиг камеры сдвигает пятна, а не пересоздаёт их', () => {
    const a = warmLights(300, 3, 4000, 0);
    const b = warmLights(300, 3, 4000, 0);
    expect(a.map((s) => s.x)).toEqual(b.map((s) => s.x));
    const shifted = warmLights(340, 3, 4000, 0);
    const shared = shifted.filter((s) => a.some((o) => o.x === s.x));
    expect(shared.length).toBeGreaterThan(0);
  });

  it('неоновые пятна не вылетают за экран', () => {
    for (const s of neonLights(500, 6, 0.7)) {
      expect(s.x - 500).toBeGreaterThan(-40);
      expect(s.x - 500).toBeLessThan(360);
      expect(s.power).toBeGreaterThan(0);
    }
  });

  it('точка рта на нижней части лица (y − 22.5) и сдвинута по взгляду ±4.5', () => {
    const right = breathMouth({ x: 100, y: 120, facing: 1, seed: 1 });
    expect(right.x).toBe(104.5);
    expect(right.y).toBe(97.5);
    const left = breathMouth({ x: 100, y: 120, facing: -1, seed: 1 });
    expect(left.x).toBe(95.5);
    expect(left.y).toBe(97.5);
    // крупный босс (rig.scale 1.25) — рот выше и дальше вперёд
    const bigBoss = breathMouth({ x: 100, y: 120, facing: 1, seed: 1, scale: 1.25 });
    expect(bigBoss.y).toBeCloseTo(91.875, 5);
    expect(bigBoss.x).toBeCloseTo(105.625, 5);
  });

  it('лежачие/мёртвые не выпускают пар (drawBreath пропускает prone)', () => {
    resetAtmosphereCache();
    let drawn = 0;
    const ctx = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
      imageSmoothingEnabled: false,
      fillStyle: '',
      save: (): void => undefined,
      restore: (): void => undefined,
      drawImage: (): void => { drawn++; },
      fillRect: (): void => { drawn++; },
    } as unknown as CanvasRenderingContext2D;
    const prone: BreathActor = { x: 0, y: 120, facing: 1, seed: 1, prone: true };
    for (const t of [0, 0.5, 1, 1.5, 2, 2.5, 3]) drawBreath(ctx, 3, [prone], t);
    expect(drawn).toBe(0);
  });

  it('фаза дыхания предсказуема и повторяется каждый цикл', () => {
    expect(breathPhase(3, 0.5)).toEqual(breathPhase(3, 0.5));
    // выдох (1.1 с) короче периода, поэтому в любом окне 3.5 с он случится
    for (let seed = 0; seed < 8; seed++) {
      const samples = [0.1, 0.6, 1.1, 1.6, 2.1, 2.6, 3.1, 3.5];
      expect(samples.some((t) => breathPhase(seed, t).active), `сид ${seed}`).toBe(true);
    }
  });
});

describe('Атмосфера: рендер без DOM (node)', () => {
  function mockCtx(): CanvasRenderingContext2D {
    return {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over' as GlobalCompositeOperation,
      imageSmoothingEnabled: false,
      fillStyle: '',
      save: (): void => undefined,
      restore: (): void => undefined,
      fillRect: (): void => undefined,
      drawImage: (): void => undefined,
    } as unknown as CanvasRenderingContext2D;
  }

  it('renderAtmosphere не падает в любом акте и восстанавливает состояние ctx', () => {
    for (let act = 0; act <= 6; act++) {
      const ctx = mockCtx();
      renderAtmosphere(ctx, 100 * act, act, 4000, 1.25);
      expect(ctx.globalAlpha).toBe(1);
      expect(ctx.globalCompositeOperation).toBe('source-over');
    }
  });
});
