/** Развилка «задеть прохожего → извиниться / сражаться» (docs/02 §6.5). */

export type BumpChoice = 'apologize' | 'fight';

export interface BumpOutcome {
  karma: number;
  heat: number;
  money: number;
  knockdown: boolean;
}

export function resolveBump(choice: BumpChoice): BumpOutcome {
  if (choice === 'apologize') {
    return { karma: 0, heat: 0, money: 0, knockdown: false };
  }
  return {
    karma: -10,
    heat: 1,
    money: 2000 + Math.floor(Math.random() * 3001), // 2000..5000
    knockdown: true,
  };
}
