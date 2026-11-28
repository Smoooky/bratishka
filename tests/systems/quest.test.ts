import { describe, expect, it } from 'vitest';
import type { ActConfig } from '../../src/contracts/act-config';
import type { DialogsFile } from '../../src/contracts/dialog';
import { EventBus } from '../../src/contracts/events';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { ACT_START_MINUTES, QuestSystem } from '../../src/systems/QuestSystem';

const ACT1: ActConfig = {
  actId: 1,
  title: 'АКТ I',
  length: 2000,
  walkBoundsY: [114, 168],
  buildings: [],
  waves: [],
  interactables: [
    { id: 'CHAIKHANA', x: 200 },
    { id: 'DOOR', x: 500, dialogId: 'dlg_door' },
  ],
  zones: [{ id: 'COURTYARD', x: 100, w: 50 }],
};

const ACT2: ActConfig = {
  actId: 2,
  title: 'АКТ II',
  length: 1500,
  walkBoundsY: [114, 168],
  buildings: [],
  interactables: [],
  waves: [],
  zones: [],
};

const DIALOGS: DialogsFile = {
  dialogs: [
    { id: 'dlg_auto', act: 1, trigger: { type: 'auto' }, lines: [{ speaker: '—', text: 'Старт.' }] },
    {
      id: 'dlg_zone',
      act: 1,
      trigger: { type: 'zone', id: 'COURTYARD' },
      lines: [{ speaker: '—', text: 'Двор.' }],
    },
    {
      id: 'dlg_chai',
      act: 1,
      trigger: { type: 'interactable', id: 'CHAIKHANA' },
      lines: [{ speaker: 'Али', text: 'Привет.' }],
    },
    { id: 'dlg_door', act: 1, lines: [{ speaker: '—', text: 'Дверь.' }] },
    {
      id: 'dlg_boss',
      act: 1,
      trigger: { type: 'boss', id: 'BOSS_COLLECTOR' },
      lines: [{ speaker: '—', text: 'Босс.' }],
    },
    {
      id: 'dlg_gated',
      act: 1,
      trigger: { type: 'interactable', id: 'CHAIKHANA' },
      requires: 'flag:vip',
      lines: [{ speaker: '—', text: 'VIP.' }],
    },
    { id: 'dlg_act2_auto', act: 2, trigger: { type: 'auto' }, lines: [{ speaker: '—', text: 'Метро.' }] },
  ],
};

function makeQuest(bus = new EventBus()): QuestSystem {
  return new QuestSystem([ACT1, ACT2], DIALOGS, bus);
}

describe('QuestSystem (T3-05, T3-06)', () => {
  it('auto-триггер срабатывает один раз на старте акта', () => {
    const q = makeQuest();
    const save = createDefaultSaveState();
    save.currentAct = 1;
    expect(q.update(save, 0)).toEqual(['dlg_auto']);
    expect(q.update(save, 0)).toEqual([]);
  });

  it('zone-триггер: playerX внутри зоны, один раз', () => {
    const q = makeQuest();
    const save = createDefaultSaveState();
    save.currentAct = 1;
    q.update(save, 0); // auto
    expect(q.update(save, 300)).toEqual([]); // вне зоны
    expect(q.update(save, 120)).toEqual(['dlg_zone']);
    expect(q.update(save, 130)).toEqual([]); // повторно не срабатывает
  });

  it('interactable: по trigger.id узла и по dialogId из ActConfig', () => {
    const q = makeQuest();
    const save = createDefaultSaveState();
    save.currentAct = 1;
    q.update(save, 0);
    expect(q.update(save, 999, 'CHAIKHANA')).toEqual(['dlg_chai']);
    expect(q.update(save, 999, 'DOOR')).toEqual(['dlg_door']);
  });

  it('boss-триггер по interactId', () => {
    const q = makeQuest();
    const save = createDefaultSaveState();
    save.currentAct = 1;
    q.update(save, 0);
    expect(q.update(save, 999, 'BOSS_COLLECTOR')).toEqual(['dlg_boss']);
  });

  it('requires узла — гейт: без флага не срабатывает, с флагом — да', () => {
    const q = makeQuest();
    const save = createDefaultSaveState();
    save.currentAct = 1;
    q.update(save, 0);
    expect(q.update(save, 0, 'CHAIKHANA')).toEqual(['dlg_chai']); // dlg_gated скрыт
    save.flags['vip'] = true;
    expect(q.update(save, 0, 'CHAIKHANA')).toEqual(['dlg_gated']);
  });

  it('actTransition: currentAct, стартовое время акта, событие, сброс fired', () => {
    const bus = new EventBus();
    const q = makeQuest(bus);
    const acts: number[] = [];
    bus.on('act:transition', ({ act }) => acts.push(act));

    const save = createDefaultSaveState();
    save.currentAct = 1;
    q.update(save, 0); // auto акта 1 сработал

    const next = q.actTransition(save, 2);
    expect(next).not.toBe(save);
    expect(next.currentAct).toBe(2);
    expect(next.timeMinutes).toBe(ACT_START_MINUTES[2]); // 1385 = 23:05
    expect(acts).toEqual([2]);

    // auto нового акта срабатывает после перехода
    expect(q.update(next, 0)).toEqual(['dlg_act2_auto']);

    // обратный переход сбрасывает fired-set
    const back = q.actTransition(next, 1);
    expect(back.timeMinutes).toBe(1355);
    expect(q.update(back, 0)).toContain('dlg_auto');
  });

  it('таблица стартовых времён актов (docs/07 §10)', () => {
    expect(ACT_START_MINUTES).toEqual({
      0: 1345,
      1: 1355,
      2: 1385,
      3: 1405,
      4: 1418,
      5: 1428,
      6: 1436,
    });
  });
});
