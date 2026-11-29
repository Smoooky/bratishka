import { describe, expect, it } from 'vitest';
import { MemorySystem } from '../../src/systems/MemorySystem';
import { EventBus } from '../../src/contracts/events';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import type { MemoriesFile } from '../../src/contracts/memory';

const FILE: MemoriesFile = {
  memories: [
    {
      id: 'mem_box',
      act: 0,
      title: 'Первая смена',
      trigger: { type: 'auto' },
      lines: [{ speaker: 'Бригадир', text: 'Держи короб.' }],
      bonus: { hp: 10 },
    },
    {
      id: 'mem_yard',
      act: 1,
      title: 'Держу',
      trigger: { type: 'interactable', id: 'YARD_BIKE' },
      lines: [{ speaker: 'Тимур (8)', text: 'Не отпускай!' }],
      bonus: { hp: 10 },
    },
  ],
};

describe('MemorySystem', () => {
  it('срабатывает по акту и триггеру, разово', () => {
    const sys = new MemorySystem(FILE, new EventBus());
    const save = createDefaultSaveState();

    const box = sys.tryTrigger(save, 0, { type: 'auto' });
    expect(box?.id).toBe('mem_box');

    const seen = sys.view(save, 'mem_box');
    expect(seen.memories).toContain('mem_box');
    expect(seen.hp).toBe(100); // бонус +10 клампится к максимуму

    // повторно не срабатывает
    expect(sys.tryTrigger(seen, 0, { type: 'auto' })).toBeNull();
  });

  it('предметный триггер срабатывает по id', () => {
    const sys = new MemorySystem(FILE, new EventBus());
    const save = createDefaultSaveState();
    expect(sys.tryTrigger(save, 1, { type: 'interactable', id: 'YARD_BIKE' })?.id).toBe('mem_yard');
    expect(sys.tryTrigger(save, 1, { type: 'interactable', id: 'OTHER' })).toBeNull();
  });

  it('бонус применяется и лечит (при неполном HP)', () => {
    const sys = new MemorySystem(FILE, new EventBus());
    const save = { ...createDefaultSaveState(), hp: 50 };
    const out = sys.view(save, 'mem_box');
    expect(out.hp).toBe(60);
  });

  it('метро: зонное воспоминание не зацикливается после просмотра', () => {
    const metroFile: MemoriesFile = {
      memories: [
        {
          id: 'mem_metro',
          act: 2,
          title: 'Дорога',
          trigger: { type: 'zone', id: 'ESCALATOR' },
          lines: [{ speaker: 'Отец', text: 'Запомни дорогу.' }],
          bonus: { stamina: 10 },
        },
      ],
    };
    const sys = new MemorySystem(metroFile, new EventBus());
    const save = createDefaultSaveState();
    const trigger = { type: 'zone', id: 'ESCALATOR' };
    expect(sys.tryTrigger(save, 2, trigger)?.id).toBe('mem_metro');
    // рантайм применяет view по окончании кат-сцены — без этого зона открывала
    // воспоминание заново каждый кадр (бесконечный цикл)
    const seen = sys.view(save, 'mem_metro');
    expect(seen.memories).toContain('mem_metro');
    expect(sys.tryTrigger(seen, 2, trigger)).toBeNull();
  });

  it('эмитит memory:viewed', () => {
    const bus = new EventBus();
    const sys = new MemorySystem(FILE, bus);
    const seen: string[] = [];
    bus.on('memory:viewed', ({ id }) => seen.push(id));
    sys.view(createDefaultSaveState(), 'mem_box');
    expect(seen).toEqual(['mem_box']);
  });
});
