import { describe, expect, it } from 'vitest';
import type { DialogsFile } from '../../src/contracts/dialog';
import { EventBus } from '../../src/contracts/events';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { DialogSystem } from '../../src/systems/DialogSystem';

const FILE: DialogsFile = {
  dialogs: [
    {
      id: 'dlg_ali_start',
      act: 1,
      lines: [
        { speaker: 'Али', text: 'Санёк! Заждался.' },
        { speaker: 'Али', text: 'Ты легенда района!', requires: 'karma >= 20' },
        { speaker: 'Али', text: 'Кассу не трогай.', requires: 'not flag:caught' },
      ],
      choices: [
        {
          id: 'deliver',
          text: 'Взять заказ',
          effects: { give: ['PLOV'], money: 15000, flags: ['act1_plov_taken'] },
          next: 'dlg_ali_delivered',
        },
        {
          id: 'bribe',
          text: 'Откупиться',
          requires: 'money >= 10000',
          next: null,
        },
      ],
      onEnd: null,
    },
    {
      id: 'dlg_ali_delivered',
      act: 1,
      lines: [{ speaker: 'Али', text: 'Горячий дошёл!' }],
      onEnd: null,
    },
    {
      id: 'dlg_act2_cordon',
      act: 2,
      requires: 'heat >= 2',
      lines: [{ speaker: 'ППС', text: 'Стой!' }],
    },
  ],
};

describe('DialogSystem (T3-01, T3-04)', () => {
  it('getNode / nodeAvailable по requires узла', () => {
    const ds = new DialogSystem(FILE, new EventBus());
    const save = createDefaultSaveState();
    expect(ds.getNode('dlg_ali_start')?.id).toBe('dlg_ali_start');
    expect(ds.getNode('dlg_nope')).toBeUndefined();

    const cordon = ds.getNode('dlg_act2_cordon');
    expect(cordon).toBeDefined();
    expect(ds.nodeAvailable(cordon!, save)).toBe(false);
    save.policeHeat = 2;
    expect(ds.nodeAvailable(cordon!, save)).toBe(true);
  });

  it('visibleLines фильтрует реплики по requires', () => {
    const ds = new DialogSystem(FILE, new EventBus());
    const node = ds.getNode('dlg_ali_start')!;
    const save = createDefaultSaveState();

    // karma 0, флага caught нет → 2 из 3 реплик
    expect(ds.visibleLines(node, save).map((l) => l.text)).toEqual([
      'Санёк! Заждался.',
      'Кассу не трогай.',
    ]);

    save.karma = 25;
    save.flags['caught'] = true;
    expect(ds.visibleLines(node, save).map((l) => l.text)).toEqual([
      'Санёк! Заждался.',
      'Ты легенда района!',
    ]);
  });

  it('availableChoices фильтрует выборы по requires', () => {
    const ds = new DialogSystem(FILE, new EventBus());
    const node = ds.getNode('dlg_ali_start')!;
    const save = createDefaultSaveState(); // money 1500 < 10000
    expect(ds.availableChoices(node, save).map((c) => c.id)).toEqual(['deliver']);
    save.money = 20000;
    expect(ds.availableChoices(node, save).map((c) => c.id)).toEqual([
      'deliver',
      'bribe',
    ]);
  });

  it('choose применяет эффекты, возвращает next, эмитит effect:applied', () => {
    const bus = new EventBus();
    const ds = new DialogSystem(FILE, bus);
    const save = createDefaultSaveState();
    const events: string[] = [];
    bus.on('effect:applied', ({ sourceId }) => events.push(sourceId));

    const res = ds.choose(save, 'dlg_ali_start', 'deliver');
    expect(res.next).toBe('dlg_ali_delivered');
    expect(res.save.money).toBe(16500);
    expect(res.save.inventory).toContain('PLOV');
    expect(res.save.flags['act1_plov_taken']).toBe(true);
    expect(events).toEqual(['dlg_ali_start:deliver']);
    // исходный сейв не тронут
    expect(save.money).toBe(1500);

    // выбор без эффектов → сейв тот же, next null
    const res2 = ds.choose(save, 'dlg_ali_start', 'bribe');
    expect(res2.save).toBe(save);
    expect(res2.next).toBeNull();
  });

  it('start/end эмитят dialog:start и dialog:end', () => {
    const bus = new EventBus();
    const ds = new DialogSystem(FILE, bus);
    const events: string[] = [];
    bus.on('dialog:start', ({ id }) => events.push(`start:${id}`));
    bus.on('dialog:end', ({ id }) => events.push(`end:${id}`));

    ds.start('dlg_ali_start');
    ds.end('dlg_ali_start');
    expect(events).toEqual(['start:dlg_ali_start', 'end:dlg_ali_start']);
    expect(() => ds.start('dlg_nope')).toThrow();
    expect(() => ds.choose(createDefaultSaveState(), 'dlg_ali_start', 'nope')).toThrow();
  });

  it('complete применяет узловые effects и эмитит события', () => {
    const bus = new EventBus();
    const FILE2: DialogsFile = {
      dialogs: [
        {
          id: 'dlg_order',
          act: 0,
          lines: [{ speaker: 'Житель', text: 'Держи.' }],
          effects: { money: 700, flags: ['act0_order3_done'] },
          onEnd: null,
        },
        {
          id: 'dlg_empty',
          act: 0,
          lines: [{ speaker: '—', text: '...' }],
          onEnd: null,
        },
      ],
    };
    const ds = new DialogSystem(FILE2, bus);
    const effects: string[] = [];
    bus.on('effect:applied', ({ sourceId }) => effects.push(sourceId));

    const save = createDefaultSaveState();
    const res = ds.complete(save, 'dlg_order');
    expect(res.money).toBe(2200);
    expect(res.flags['act0_order3_done']).toBe(true);
    expect(effects).toEqual(['dlg_order']);
    expect(save.money).toBe(1500); // иммутабельность

    // узел без effects → тот же сейв, события нет
    const res2 = ds.complete(save, 'dlg_empty');
    expect(res2).toBe(save);
  });
});
