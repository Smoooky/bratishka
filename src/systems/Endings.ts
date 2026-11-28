import type { Ending, SaveState } from '../contracts/save-state';
import { resolveEnding } from './KarmaSystem';

/** Реплика экрана финала; `speaker: ''` — ремарка/титры. */
export interface EndingLine {
  speaker: string;
  text: string;
}

/** Сценарий концовки: заголовок и строки для экрана финала. */
export interface EndingScript {
  title: string;
  lines: EndingLine[];
}

/** Концовки (docs/05 §10.7–10.9): краткие реплики/титры. */
const SCRIPTS: Record<Ending, EndingScript> = {
  light: {
    title: 'Светлый финал',
    lines: [
      { speaker: '', text: 'За окнами гремят залпы салюта.' },
      { speaker: 'Тимур', text: 'Ты правда пришёл.' },
      { speaker: 'Саня', text: 'Я же сказал. До полуночи.' },
      { speaker: 'Саня', text: 'Держи. Это тебе.' },
      { speaker: 'Тимур', text: 'Это же... папины.' },
      { speaker: 'Саня', text: 'Теперь твои.' },
      { speaker: 'Саня', text: 'С Новым годом, братишка.' },
      { speaker: 'Тимур', text: 'С Новым годом, Сань.' },
      { speaker: '', text: 'Город внизу празднует; впереди — новая жизнь.' },
    ],
  },
  neutral: {
    title: 'Нейтральный финал',
    lines: [
      { speaker: 'Тимур', text: 'Саня...' },
      { speaker: 'Саня', text: 'Молчи. Просто молчи.' },
      { speaker: '', text: 'Тяжёлое молчаливое объятие на ветру.' },
      { speaker: '', text: 'Они выжили. Завтра им придётся уехать из города.' },
    ],
  },
  dark: {
    title: 'Тёмный финал',
    lines: [
      { speaker: '', text: 'Внизу, у подножия башни, вспыхивают красно-синие огни.' },
      { speaker: 'Тимур', text: 'Саня, там... внизу...' },
      { speaker: 'Саня', text: 'Я знаю.' },
      { speaker: 'Саня', text: 'Беги. Дальше я сам.' },
      { speaker: 'Тимур', text: 'Нет!' },
      { speaker: 'Саня', text: 'Беги, я сказал.' },
      { speaker: '', text: 'Тимур уходит через чёрный ход; Саня остаётся.' },
      { speaker: '', text: 'Салют. Красно-синие огни. Новый год.' },
    ],
  },
};

/** Сценарий концовки для экрана финала. */
export function endingScript(ending: Ending): EndingScript {
  return SCRIPTS[ending];
}

/**
 * Выбор концовки (docs/06 §6): обёртка над `resolveEnding`.
 * Тёмная при `karma <= -20` ИЛИ `heat == 3`; иначе светлая при `karma >= 20`; иначе нейтральная.
 */
export function endingConditions(save: SaveState): Ending {
  return resolveEnding(save);
}
