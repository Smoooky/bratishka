/** Задержание при Розыске ≥1: взятка / сдаться / сопротивление (docs/07 §9). */

import type { SaveState } from '../contracts/save-state';
import { KarmaSystem } from './KarmaSystem';

export type ArrestChoice = 'bribe' | 'surrender' | 'resist';

export interface ArrestOption {
  id: ArrestChoice;
  label: string;
  available: boolean;
}

export interface ArrestResult {
  save: SaveState;
  text: string;
  sfx: string;
  /** Сколько ППС подтягивается при сопротивлении. */
  spawnPolice: number;
}

/** Варианты задержания; взятка показана, если хватает денег. */
export function arrestOptions(save: SaveState): ArrestOption[] {
  const cost = KarmaSystem.bribeCost(save.policeHeat);
  return [
    {
      id: 'bribe',
      label: cost > 0 ? `Взятка — ${cost} ₽` : 'Взятка недоступна',
      available: cost > 0 && save.money >= cost,
    },
    { id: 'surrender', label: 'Сдаться спокойно', available: true },
    { id: 'resist', label: 'Сопротивляться', available: true },
  ];
}

/** Разрешить выбор задержания (чистая функция — проверяется тестами). */
export function resolveArrest(save: SaveState, choice: ArrestChoice): ArrestResult {
  if (choice === 'bribe') {
    const next = new KarmaSystem().bribe(save);
    if (next === save) {
      return { save, text: 'Нечем платить — вас ведут в отделение', sfx: 'door', spawnPolice: 0 };
    }
    return { save: next, text: 'Полицейский прячет купюры. Вас отпускают.', sfx: 'cash', spawnPolice: 0 };
  }
  if (choice === 'surrender') {
    return {
      save: {
        ...save,
        policeHeat: Math.max(0, save.policeHeat - 1),
        karma: Math.min(100, save.karma + 5),
      },
      text: 'Вы едете в отделение — и сбегаете по дороге',
      sfx: 'door',
      spawnPolice: 0,
    };
  }
  return {
    save: { ...save, policeHeat: Math.min(3, save.policeHeat + 1) },
    text: 'Погоня продолжается!',
    sfx: 'police_sirens',
    spawnPolice: 2,
  };
}
