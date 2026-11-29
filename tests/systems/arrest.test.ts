import { describe, expect, it } from 'vitest';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { arrestOptions, resolveArrest } from '../../src/systems/Arrest';

describe('Задержание (обобщённая механика, docs/07 §9)', () => {
  it('взятка доступна только если хватает денег', () => {
    const poor = { ...createDefaultSaveState(), policeHeat: 2, money: 1000 };
    const rich = { ...createDefaultSaveState(), policeHeat: 2, money: 30000 };
    expect(arrestOptions(poor).find((o) => o.id === 'bribe')?.available).toBe(false);
    expect(arrestOptions(rich).find((o) => o.id === 'bribe')?.available).toBe(true);
  });

  it('взятка снимает 1 звезду (при heat=3 — 2) и списывает деньги', () => {
    const save = { ...createDefaultSaveState(), policeHeat: 2, money: 30000 };
    const res = resolveArrest(save, 'bribe');
    expect(res.save.policeHeat).toBe(1);
    expect(res.save.money).toBe(18000);
    expect(res.sfx).toBe('cash');
    expect(res.spawnPolice).toBe(0);
  });

  it('сдаться: −1 звезда, +5 кармы, без драки', () => {
    const save = { ...createDefaultSaveState(), policeHeat: 2, karma: 10 };
    const res = resolveArrest(save, 'surrender');
    expect(res.save.policeHeat).toBe(1);
    expect(res.save.karma).toBe(15);
    expect(res.spawnPolice).toBe(0);
  });

  it('сопротивление: +1 звезда и подмога', () => {
    const save = { ...createDefaultSaveState(), policeHeat: 1 };
    const res = resolveArrest(save, 'resist');
    expect(res.save.policeHeat).toBe(2);
    expect(res.spawnPolice).toBe(2);
  });
});
