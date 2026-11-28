/** Расходуемые предметы инвентаря (docs/16 §6.2). */

export interface ItemEffect {
  /** Восстановление HP. */
  hp: number;
  /** Восстановление голода. */
  hunger: number;
  /** Короткая подпись для HUD. */
  label: string;
}

export const ITEM_EFFECTS: Record<string, ItemEffect> = {
  MANDARIN: { hp: 20, hunger: 15, label: 'МАНДАРИН' },
  HOT_TEA: { hp: 35, hunger: 15, label: 'ЧАЙ' },
  SAMSA: { hp: 60, hunger: 40, label: 'САМСА' },
  BANDAGE: { hp: 20, hunger: 0, label: 'БИНТ' },
};

/** Приоритет использования: сначала самое сытное. */
export const USABLE_ORDER: readonly string[] = ['SAMSA', 'HOT_TEA', 'MANDARIN', 'BANDAGE'];

/** Первый расходуемый предмет в инвентаре (или null). */
export function firstUsableItem(inventory: readonly string[]): string | null {
  return USABLE_ORDER.find((id) => inventory.includes(id)) ?? null;
}

/** Подпись предмета для HUD. */
export function itemLabel(item: string | null): string {
  if (!item) return '—';
  return ITEM_EFFECTS[item]?.label ?? item;
}
