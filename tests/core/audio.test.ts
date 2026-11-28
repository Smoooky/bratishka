import { describe, expect, it } from 'vitest';
import { duckGain, SFX_PRESETS } from '../../src/core/AudioSystem';

describe('AudioSystem (чистые хелперы)', () => {
  it('дукинг: −6 дБ ≈ 0.5 при активном диалоге', () => {
    expect(duckGain(true)).toBe(0.5);
    expect(duckGain(false)).toBe(1);
  });

  it('есть основные категории SFX', () => {
    for (const k of ['hit', 'hit_heavy', 'box', 'cash', 'step', 'jump', 'ui', 'siren', 'door', 'heartbeat']) {
      expect(SFX_PRESETS[k], k).toBeDefined();
    }
  });

  it('пресеты имеют длительность > 0 и громкость в (0, 1]', () => {
    for (const p of Object.values(SFX_PRESETS)) {
      expect(p.dur).toBeGreaterThan(0);
      expect(p.vol).toBeGreaterThan(0);
      expect(p.vol).toBeLessThanOrEqual(1);
    }
  });
});
