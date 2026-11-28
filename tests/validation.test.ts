import { describe, expect, it } from 'vitest';
import { DialogsFileSchema, type DialogsFile } from '../src/contracts/dialog';
import { ActConfigSchema } from '../src/contracts/act-config';
import { MemoriesFileSchema } from '../src/contracts/memory';

const validDialogs: DialogsFile = {
  dialogs: [
    {
      id: 'dlg_test',
      act: 1,
      trigger: { type: 'interactable', id: 'CHAIKHANA' },
      lines: [{ speaker: 'Али', text: 'Санёк!' }],
      choices: [
        {
          id: 'ok',
          text: 'Взять заказ',
          effects: { give: ['PLOV'], flags: ['act1_plov_taken'] },
          next: null,
        },
      ],
      onEnd: null,
    },
  ],
};

describe('DialogsFileSchema', () => {
  it('принимает валидный файл', () => {
    expect(DialogsFileSchema.safeParse(validDialogs).success).toBe(true);
  });

  it('отклоняет реплику длиннее 110 символов', () => {
    const bad = structuredClone(validDialogs);
    bad.dialogs[0].lines[0].text = 'а'.repeat(111);
    expect(DialogsFileSchema.safeParse(bad).success).toBe(false);
  });

  it('отклоняет дубликат id узла', () => {
    const bad = structuredClone(validDialogs);
    bad.dialogs.push(structuredClone(bad.dialogs[0]));
    expect(DialogsFileSchema.safeParse(bad).success).toBe(false);
  });

  it('отклоняет недопустимое условие requires', () => {
    const bad = structuredClone(validDialogs);
    bad.dialogs[0].requires = 'karma >>> 20';
    expect(DialogsFileSchema.safeParse(bad).success).toBe(false);
  });

  it('принимает условия мини-языка', () => {
    for (const cond of [
      'karma >= 20',
      'heat == 0',
      'money >= 10000',
      'flag:act1_taxi_helped',
      'not flag:act1_watch_pawned',
      'has:FATHER_WATCH',
      'not has:SEALED_PACKAGE',
    ]) {
      const doc = structuredClone(validDialogs);
      doc.dialogs[0].requires = cond;
      expect(DialogsFileSchema.safeParse(doc).success, cond).toBe(true);
    }
  });

  it('отклоняет акт вне 0..6', () => {
    const bad = structuredClone(validDialogs);
    (bad.dialogs[0] as { act: number }).act = 7;
    expect(DialogsFileSchema.safeParse(bad).success).toBe(false);
  });

  it('принимает узловые эффекты и звуки', () => {
    const doc = structuredClone(validDialogs);
    doc.dialogs[0].effects = { money: 300, flags: ['act0_order1_done'] };
    doc.dialogs[0].sfx = ['cash'];
    expect(DialogsFileSchema.safeParse(doc).success).toBe(true);
  });
});

describe('ActConfigSchema', () => {
  it('принимает минимальный конфиг', () => {
    const cfg = {
      actId: 0,
      title: 'АКТ 0',
      length: 1000,
      walkBoundsY: [114, 168],
    };
    expect(ActConfigSchema.safeParse(cfg).success).toBe(true);
  });

  it('отклоняет пустую волну', () => {
    const cfg = {
      actId: 1,
      title: 'АКТ I',
      length: 1000,
      walkBoundsY: [114, 168],
      waves: [{ triggerX: 100, spawns: [] }],
    };
    expect(ActConfigSchema.safeParse(cfg).success).toBe(false);
  });
});

describe('MemoriesFileSchema', () => {
  it('принимает валидное воспоминание', () => {
    const doc = {
      memories: [
        {
          id: 'mem_box',
          act: 0,
          title: 'Первая смена',
          trigger: { type: 'auto' },
          lines: [{ speaker: 'Бригадир', text: 'Держи короб.' }],
          bonus: { hp: 10 },
        },
      ],
    };
    expect(MemoriesFileSchema.safeParse(doc).success).toBe(true);
  });

  it('отклоняет id не в формате mem_*', () => {
    const doc = {
      memories: [
        {
          id: 'dlg_box',
          act: 0,
          title: 'x',
          trigger: { type: 'auto' },
          lines: [{ speaker: 'a', text: 'b' }],
          bonus: {},
        },
      ],
    };
    expect(MemoriesFileSchema.safeParse(doc).success).toBe(false);
  });
});
