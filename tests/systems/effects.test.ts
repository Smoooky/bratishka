import { describe, expect, it } from 'vitest';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { applyEffect } from '../../src/systems/effects';

describe('applyEffect (docs/05 §1)', () => {
  it('дельта денег, кламп снизу 0', () => {
    const save = createDefaultSaveState(); // 1500
    expect(applyEffect(save, { money: 15000 }).save.money).toBe(16500);
    expect(applyEffect(save, { money: -99999 }).save.money).toBe(0);
  });

  it('moneySet устанавливает значение (слом счётчика)', () => {
    const save = createDefaultSaveState();
    const { save: next } = applyEffect(save, {
      moneySet: 0,
      moneyCounterBroken: true,
    });
    expect(next.money).toBe(0);
    expect(next.moneyCounterBroken).toBe(true);
  });

  it('клампы: karma ±100, heat 0..3, hp/stamina/hunger 0..100', () => {
    const save = createDefaultSaveState();
    save.karma = 95;
    save.hp = 90;
    expect(applyEffect(save, { karma: 20 }).save.karma).toBe(100);
    expect(applyEffect(save, { karma: -200 }).save.karma).toBe(-100);
    expect(applyEffect(save, { heat: 5 }).save.policeHeat).toBe(3);
    expect(applyEffect(save, { heat: -1 }).save.policeHeat).toBe(0);
    expect(applyEffect(save, { hp: 50 }).save.hp).toBe(100);
    expect(applyEffect(save, { hp: -200 }).save.hp).toBe(0);
    expect(applyEffect(save, { stamina: -150 }).save.stamina).toBe(0);
    expect(applyEffect(save, { hunger: 150 }).save.hunger).toBe(100);
  });

  it('время: timeMinutes устанавливает, timeDelta округляет дробные минуты', () => {
    const save = createDefaultSaveState(); // 1345
    expect(applyEffect(save, { timeMinutes: 1400 }).save.timeMinutes).toBe(1400);
    expect(applyEffect(save, { timeDelta: 0.6 }).save.timeMinutes).toBe(1346);
    expect(applyEffect(save, { timeDelta: -1.4 }).save.timeMinutes).toBe(1344);
  });

  it('timeDelta −0.5 округляется от нуля, а не схлопывается в 0', () => {
    const save = createDefaultSaveState(); // 1345
    expect(applyEffect(save, { timeDelta: -0.5 }).save.timeMinutes).toBe(1344);
    expect(applyEffect(save, { timeDelta: 0.5 }).save.timeMinutes).toBe(1346);
  });

  it('vehicle, unlock, flags', () => {
    const save = createDefaultSaveState();
    const { save: next } = applyEffect(save, {
      vehicle: 'scooter',
      unlock: 'taxi_shortcut',
      flags: ['act1_plov_taken', 'act1_met_dealer'],
    });
    expect(next.vehicle).toBe('scooter');
    expect(next.flags['unlock_taxi_shortcut']).toBe(true);
    expect(next.flags['act1_plov_taken']).toBe(true);
    expect(next.flags['act1_met_dealer']).toBe(true);
    expect(applyEffect(next, { vehicle: null }).save.vehicle).toBeNull();
  });

  it('give/take: give без дублей, take не падает без предмета', () => {
    const save = createDefaultSaveState(); // FATHER_WATCH
    const { save: withPlov } = applyEffect(save, { give: ['PLOV'] });
    expect(withPlov.inventory).toEqual(['FATHER_WATCH', 'PLOV']);
    expect(applyEffect(withPlov, { give: ['PLOV'] }).save.inventory).toEqual([
      'FATHER_WATCH',
      'PLOV',
    ]);
    expect(applyEffect(withPlov, { take: ['PLOV'] }).save.inventory).toEqual([
      'FATHER_WATCH',
    ]);
    expect(applyEffect(save, { take: ['NOPE'] }).save.inventory).toEqual([
      'FATHER_WATCH',
    ]);
  });

  it('иммутабельность: исходный сейв не меняется', () => {
    const save = createDefaultSaveState();
    const snapshot = JSON.parse(JSON.stringify(save)) as unknown;
    const { save: next, applied } = applyEffect(save, {
      money: 100,
      karma: 5,
      flags: ['f'],
      give: ['X'],
    });
    expect(save).toEqual(snapshot);
    expect(next).not.toBe(save);
    expect(applied.length).toBe(4);
    expect(applied[0]).toContain('money +100');
  });
});
