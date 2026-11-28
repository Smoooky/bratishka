import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, evaluateAchievements } from '../../src/systems/Achievements';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import type { SaveState } from '../../src/contracts/save-state';

/** Сейв с дополнительными флагами. */
function withFlags(save: SaveState, flags: Record<string, boolean>): SaveState {
  return { ...save, flags: { ...save.flags, ...flags } };
}

describe('Achievements', () => {
  it('реестр содержит 12 ачивок docs/04 §6.3 в заданном порядке', () => {
    expect(ACHIEVEMENTS).toHaveLength(12);
    expect(ACHIEVEMENTS.map((a) => a.id)).toEqual([
      'first_delivery',
      'honest_courier',
      'dark_path',
      'metro_runner',
      'breaking_point',
      'rage_unlocked',
      'light_ending',
      'neutral_ending',
      'dark_ending',
      'survivor',
      'family_heirloom',
      'family_album',
    ]);
  });

  it('first_delivery по флагу act0_order1_done', () => {
    const save = withFlags(createDefaultSaveState(), { act0_order1_done: true });
    expect(evaluateAchievements(save)).toContain('first_delivery');
    expect(evaluateAchievements(createDefaultSaveState())).not.toContain('first_delivery');
  });

  it('honest_courier: прошёл Акт I без краж', () => {
    const honest = withFlags(createDefaultSaveState(), { act2_started: true });
    expect(evaluateAchievements(honest)).toContain('honest_courier');
    // кража пакета или залог часов ломают честность
    expect(evaluateAchievements(withFlags(honest, { act1_alley_deal: true }))).not.toContain(
      'honest_courier',
    );
    expect(evaluateAchievements(withFlags(honest, { act1_watch_pawned: true }))).not.toContain(
      'honest_courier',
    );
  });

  it('dark_path: прошёл Акт I по тёмному пути', () => {
    const dark = withFlags(createDefaultSaveState(), {
      act2_started: true,
      act1_alley_deal: true,
      act1_watch_pawned: true,
    });
    expect(evaluateAchievements(dark)).toContain('dark_path');
    // не хватает одной сделки — нет ачивки
    expect(
      evaluateAchievements(withFlags(createDefaultSaveState(), { act2_started: true, act1_alley_deal: true })),
    ).not.toContain('dark_path');
  });

  it('survivor и family_album', () => {
    expect(evaluateAchievements({ ...createDefaultSaveState(), completed: true })).toContain('survivor');
    expect(
      evaluateAchievements({ ...createDefaultSaveState(), memories: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }),
    ).toContain('family_album');
    // 6 воспоминаний — неполный альбом
    expect(
      evaluateAchievements({ ...createDefaultSaveState(), memories: ['a', 'b', 'c', 'd', 'e', 'f'] }),
    ).not.toContain('family_album');
  });

  it('family_heirloom: часы сохранены + светлый финал', () => {
    const save = withFlags({ ...createDefaultSaveState(), ending: 'light' }, { act1_watch_kept: true });
    expect(evaluateAchievements(save)).toContain('family_heirloom');
    // без светлого финала — нет
    expect(evaluateAchievements(withFlags(createDefaultSaveState(), { act1_watch_kept: true }))).not.toContain(
      'family_heirloom',
    );
  });
});
