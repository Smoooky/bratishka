import { describe, expect, it } from 'vitest';
import { createNewSave } from '../state/SaveState';
import { HEAT_DECAY_TICKS, KarmaSystem, karmaPolarity } from './KarmaSystem';

describe('KarmaSystem', () => {
  it('clamps karma and heat', () => {
    const s = createNewSave();
    const k = new KarmaSystem();
    k.applyDeed(s, -500, 7);
    expect(s.karma).toBe(-100);
    expect(s.policeHeat).toBe(3);
  });

  it('a good deed removes one star', () => {
    const s = createNewSave();
    const k = new KarmaSystem();
    k.applyDeed(s, -10, 2);
    k.applyDeed(s, 5, 0);
    expect(s.policeHeat).toBe(1);
    expect(s.karma).toBe(-5);
  });

  it('heat decays one star per 10 game minutes without offences, and an offence restarts the clock', () => {
    const s = createNewSave();
    const k = new KarmaSystem();
    k.applyDeed(s, -10, 2);
    for (let i = 0; i < HEAT_DECAY_TICKS - 1; i++) k.tick(s);
    expect(s.policeHeat).toBe(2);
    k.applyDeed(s, -8, 1);
    for (let i = 0; i < HEAT_DECAY_TICKS - 1; i++) k.tick(s);
    expect(s.policeHeat).toBe(3);
    k.tick(s);
    expect(s.policeHeat).toBe(2);
  });

  it('polarity thresholds ±20', () => {
    expect(karmaPolarity(20)).toBe('good');
    expect(karmaPolarity(19)).toBe('neutral');
    expect(karmaPolarity(-20)).toBe('dark');
  });
});
