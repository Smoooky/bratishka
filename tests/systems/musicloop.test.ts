import { describe, expect, it } from 'vitest';
import { melody } from '../../src/systems/MusicLoop';

describe('MusicLoop', () => {
  it('melody возвращает 8 нот', () => {
    expect(melody('calm')).toHaveLength(8);
    expect(melody('dark')).toHaveLength(8);
    expect(melody('boss')).toHaveLength(8);
  });

  it('melody(calm) и melody(dark) различаются и не пустые', () => {
    expect(melody('calm').length).toBeGreaterThan(0);
    expect(melody('dark').length).toBeGreaterThan(0);
    expect(melody('calm')).not.toEqual(melody('dark'));
  });

  it('melody возвращает копию: мутация результата не портит таблицу', () => {
    const first = melody('calm');
    first[0] = 0;
    expect(melody('calm')[0]).not.toBe(0);
  });
});
