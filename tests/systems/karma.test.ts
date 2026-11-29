import { describe, expect, it } from 'vitest';
import {
  dynamicSpawn,
  karmaTier,
  KarmaSystem,
  resolveEnding,
} from '../../src/systems/KarmaSystem';
import { createDefaultSaveState } from '../../src/contracts/save-state';

describe('KarmaSystem', () => {
  it('пороги кармы', () => {
    expect(karmaTier(25)).toBe('light');
    expect(karmaTier(0)).toBe('neutral');
    expect(karmaTier(-25)).toBe('dark');
    expect(karmaTier(20)).toBe('light');
    expect(karmaTier(-20)).toBe('dark');
  });

  it('пассивный спад −1 звезда за 10 минут', () => {
    const ks = new KarmaSystem();
    const save = { ...createDefaultSaveState(), policeHeat: 3 };
    let cur = save;
    for (let i = 0; i < 10; i++) cur = ks.tick(cur, 1);
    expect(cur.policeHeat).toBe(2);
  });

  it('нарушение сбрасывает отсчёт спада', () => {
    const ks = new KarmaSystem();
    const save = { ...createDefaultSaveState(), policeHeat: 3 };
    let cur = ks.tick(save, 9);
    ks.recordViolation();
    cur = ks.tick(cur, 9); // всего 18 минут, но сброс в середине
    expect(cur.policeHeat).toBe(3);
  });

  it('взятка: тратит деньги и гасит розыск', () => {
    const ks = new KarmaSystem();
    const save = { ...createDefaultSaveState(), policeHeat: 2, money: 20000 };
    const out = ks.bribe(save);
    expect(out.money).toBe(20000 - 12000);
    expect(out.policeHeat).toBe(1);
  });

  it('взятка при heat 3 гасит 2 звезды', () => {
    const ks = new KarmaSystem();
    const save = { ...createDefaultSaveState(), policeHeat: 3, money: 50000 };
    const out = ks.bribe(save);
    expect(out.policeHeat).toBe(1);
  });

  it('взятка без денег не срабатывает', () => {
    const ks = new KarmaSystem();
    const save = { ...createDefaultSaveState(), policeHeat: 2, money: 100 };
    expect(ks.bribe(save)).toBe(save);
  });

  it('dynamicSpawn по розыску', () => {
    expect(dynamicSpawn(0)).toBe(0);
    expect(dynamicSpawn(1)).toBe(1);
    expect(dynamicSpawn(2)).toBe(2);
    expect(dynamicSpawn(3)).toBe(4); // штурм при максимальном розыске
  });

  it('концовка: тёмная приоритетнее светлой при розыске 3', () => {
    const save = { ...createDefaultSaveState(), karma: 50, policeHeat: 3 };
    expect(resolveEnding(save)).toBe('dark');
    expect(resolveEnding({ ...save, policeHeat: 0 })).toBe('light');
    expect(resolveEnding({ ...save, policeHeat: 0, karma: 0 })).toBe('neutral');
  });
});
