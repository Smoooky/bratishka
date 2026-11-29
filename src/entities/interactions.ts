/** Развилка «задеть прохожего → извиниться / сражаться» (docs/02 §6.5). */

export type BumpChoice = 'apologize' | 'fight';
export type BumpResponse = 'flee' | 'fight';

export interface BumpOutcome {
  karma: number;
  heat: number;
  /** Поведение прохожего: null (извинились) / убегает / дерётся. */
  response: BumpResponse | null;
}

/**
 * Разрешить столкновение. «Сражаться» — −10 кармы, +1 розыск; реакция
 * прохожего случайна: убежит или полезет в драку (деньги — только если
 * вырубить агрессивного, через Civilian.knock()).
 */
export function resolveBump(choice: BumpChoice): BumpOutcome {
  if (choice === 'apologize') return { karma: 0, heat: 0, response: null };
  return {
    karma: -10,
    heat: 1,
    response: Math.random() < 0.5 ? 'fight' : 'flee',
  };
}
