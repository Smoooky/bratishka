import { describe, expect, it } from 'vitest';
import { firstUsableItem, itemLabel, ITEM_EFFECTS } from '../../src/systems/Items';

describe('Инвентарь (docs/16 §6.2)', () => {
  it('эффекты еды соответствуют спеке', () => {
    expect(ITEM_EFFECTS.MANDARIN).toMatchObject({ hp: 20, hunger: 15 });
    expect(ITEM_EFFECTS.HOT_TEA).toMatchObject({ hp: 35, hunger: 15 });
    expect(ITEM_EFFECTS.SAMSA).toMatchObject({ hp: 60, hunger: 40 });
    expect(ITEM_EFFECTS.BANDAGE).toMatchObject({ hp: 20, hunger: 0 });
  });

  it('первым используется самый сытный расходник', () => {
    expect(firstUsableItem(['FATHER_WATCH', 'MANDARIN', 'HOT_TEA'])).toBe('HOT_TEA');
    expect(firstUsableItem(['MANDARIN', 'SAMSA'])).toBe('SAMSA');
    expect(firstUsableItem(['FATHER_WATCH'])).toBeNull();
  });

  it('подпись для HUD', () => {
    expect(itemLabel('HOT_TEA')).toBe('ЧАЙ');
    expect(itemLabel(null)).toBe('—');
  });
});
