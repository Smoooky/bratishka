import { describe, expect, it } from 'vitest';
import { SaveManager } from './SaveManager';
import { createNewSave, deserializeSave, formatClock, formatMoney, serializeSave } from './SaveState';

describe('SaveState', () => {
  it('starts like 04-tech-spec §3', () => {
    const s = createNewSave();
    expect(s).toMatchObject({ version: '1.0.0', currentAct: 0, hp: 100, money: 1500, timeMinutes: 1345, inventory: ['FATHER_WATCH'] });
  });

  it('round-trips', () => {
    const s = createNewSave();
    s.flags.act0_done = true;
    s.money = 2700;
    const r = deserializeSave(serializeSave(s));
    expect(r.status).toBe('ok');
    expect(r.state).toEqual(s);
  });

  it('fills missing fields from an older 1.x save and clamps values', () => {
    const r = deserializeSave(JSON.stringify({ version: '1.0.0', currentAct: 1, money: 5000, karma: 500, policeHeat: 9 }));
    expect(r.status).toBe('migrated');
    expect(r.state.currentAct).toBe(1);
    expect(r.state.karma).toBe(100);
    expect(r.state.policeHeat).toBe(3);
    expect(r.state.inventory).toEqual(['FATHER_WATCH']);
  });

  it('resets with a warning on garbage, another major or a newer version', () => {
    for (const text of ['not json', '[]', JSON.stringify({ version: '2.0.0' }), JSON.stringify({ version: '1.9.0' })]) {
      const r = deserializeSave(text);
      expect(r.status).toBe('reset');
      expect(r.warning).toBeTruthy();
    }
  });

  it('formats the clock and money for the HUD', () => {
    expect(formatClock(1355)).toBe('22:35');
    expect(formatClock(1440)).toBe('00:00');
    expect(formatMoney(5_000_000)).toBe('5 000 000 ₽');
  });
});

describe('SaveManager', () => {
  it('saves through the platform and survives a failing backend', async () => {
    const store = new Map<string, string>();
    const m = new SaveManager({ save: async (k, v) => void store.set(k, v), load: async (k) => store.get(k) ?? null });
    expect(await m.load()).toBeNull();
    expect(await m.save(createNewSave())).toBe(true);
    expect((await m.load())?.state.money).toBe(1500);

    const broken = new SaveManager({ save: async () => Promise.reject(new Error('disk')), load: async () => Promise.reject(new Error('disk')) });
    const err = console.error;
    console.error = () => {};
    expect(await broken.save(createNewSave())).toBe(false);
    expect(await broken.load()).toBeNull();
    console.error = err;
  });
});
