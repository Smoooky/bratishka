import type { SaveState } from '../contracts/save-state';

/** Ачивка: id (Steamworks API name), заголовок и условие против сейва (docs/04 §6.3). */
export interface Achievement {
  id: string;
  title: string;
  condition: (save: SaveState) => boolean;
}

/**
 * 12 достижений (docs/04 §6.3). Условия читают флаги docs/06 §3.2:
 * «пройден Акт I» = `act2_started` (старт Акта II), т.к. отдельного `act1_done` нет.
 * Флага «кража кассы» в реестре нет — для «без краж» используем отсутствие
 * `act1_alley_deal` и `act1_watch_pawned`.
 */
export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_delivery',
    title: 'Первая доставка',
    condition: (s) => s.flags['act0_order1_done'] === true,
  },
  {
    id: 'honest_courier',
    title: 'Честный курьер',
    condition: (s) =>
      s.flags['act2_started'] === true &&
      !s.flags['act1_alley_deal'] &&
      !s.flags['act1_watch_pawned'],
  },
  {
    id: 'dark_path',
    title: 'Тёмный путь',
    condition: (s) =>
      s.flags['act2_started'] === true &&
      s.flags['act1_alley_deal'] === true &&
      s.flags['act1_watch_pawned'] === true,
  },
  {
    id: 'metro_runner',
    title: 'Метро-бегун',
    condition: (s) => s.flags['act2_done'] === true,
  },
  {
    id: 'breaking_point',
    title: 'Точка слома',
    condition: (s) => s.flags['act3_break'] === true,
  },
  {
    id: 'rage_unlocked',
    title: 'Ярость',
    condition: (s) => s.flags['unlock_rage'] === true,
  },
  {
    id: 'light_ending',
    title: 'Светлый финал',
    condition: (s) => s.ending === 'light',
  },
  {
    id: 'neutral_ending',
    title: 'Нейтральный финал',
    condition: (s) => s.ending === 'neutral',
  },
  {
    id: 'dark_ending',
    title: 'Тёмный финал',
    condition: (s) => s.ending === 'dark',
  },
  {
    id: 'survivor',
    title: 'Выживший',
    condition: (s) => s.completed === true,
  },
  {
    id: 'family_heirloom',
    title: 'Семейная реликвия',
    condition: (s) => s.flags['act1_watch_kept'] === true && s.ending === 'light',
  },
  {
    id: 'family_album',
    title: 'Семейный альбом',
    condition: (s) => s.memories.length === 7,
  },
];

/** Id выполненных ачивок для сейва. */
export function evaluateAchievements(save: SaveState): string[] {
  return ACHIEVEMENTS.filter((a) => a.condition(save)).map((a) => a.id);
}
