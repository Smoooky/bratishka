import { describe, expect, it } from 'vitest';
import { endingConditions, endingScript } from '../../src/systems/Endings';
import { createDefaultSaveState } from '../../src/contracts/save-state';

describe('Endings', () => {
  it('endingConditions: светлая / нейтральная / тёмная', () => {
    expect(endingConditions({ ...createDefaultSaveState(), karma: 50 })).toBe('light');
    expect(endingConditions({ ...createDefaultSaveState(), karma: 0 })).toBe('neutral');
    expect(endingConditions({ ...createDefaultSaveState(), karma: -50 })).toBe('dark');
  });

  it('endingConditions: тёмная приоритетнее светлой при розыске 3', () => {
    expect(endingConditions({ ...createDefaultSaveState(), karma: 50, policeHeat: 3 })).toBe('dark');
  });

  it('endingConditions: границы порогов', () => {
    expect(endingConditions({ ...createDefaultSaveState(), karma: 20 })).toBe('light');
    expect(endingConditions({ ...createDefaultSaveState(), karma: -20 })).toBe('dark');
  });

  it('endingScript: у каждой концовки есть заголовок и непустые реплики', () => {
    for (const ending of ['light', 'neutral', 'dark'] as const) {
      const script = endingScript(ending);
      expect(script.title.length).toBeGreaterThan(0);
      expect(script.lines.length).toBeGreaterThan(0);
      for (const line of script.lines) expect(line.text.length).toBeGreaterThan(0);
    }
  });

  it('endingScript: светлый финал содержит финальную строку', () => {
    expect(endingScript('light').lines.some((l) => l.text.includes('С Новым годом'))).toBe(true);
  });
});
