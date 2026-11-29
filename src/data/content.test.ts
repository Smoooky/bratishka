import { describe, expect, it } from 'vitest';
import dialogsJson from './dialogs.json';
import act0Json from './acts/act0.json';
import { loadContent } from './content';
import { ContentError, MAX_LINE_CHARS, parseHook } from './schema/Dialogs';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('bundled content', () => {
  it('validates dialogs.json and every act', () => {
    const c = loadContent();
    expect(c.acts.get(0)?.config.title).toContain('АКТ 0');
    // Every Act 0 node from 05-dialogues §3 is present.
    for (const id of ['dlg_act0_start', 'dlg_act0_order1', 'dlg_act0_drunk', 'dlg_act0_order2', 'dlg_act0_food', 'dlg_act0_scooter', 'dlg_act0_order3', 'dlg_act0_finale', 'dlg_intro_call']) {
      expect(c.dialogs.has(id)).toBe(true);
    }
  });

  it('keeps every line within the 110-character window limit', () => {
    for (const d of dialogsJson.dialogs) for (const l of d.lines) expect(l.text.length).toBeLessThanOrEqual(MAX_LINE_CHARS);
  });
});

describe('content validation errors', () => {
  const expectProblem = (dialogs: unknown, acts: [string, unknown][], pattern: RegExp) => {
    try {
      loadContent(dialogs, acts);
    } catch (e) {
      expect(e).toBeInstanceOf(ContentError);
      expect((e as ContentError).problems.join('\n')).toMatch(pattern);
      return;
    }
    throw new Error('expected ContentError');
  };

  it('catches a broken `next` reference', () => {
    const d = clone(dialogsJson);
    d.dialogs.find((x) => x.id === 'dlg_act0_order2')!.choices![0]!.next = 'dlg_missing';
    expectProblem(d, [['a', act0Json]], /dlg_missing/);
  });

  it('catches a bad requires string', () => {
    const d = clone(dialogsJson) as { dialogs: { id: string; choices?: { requires?: string }[] }[] };
    d.dialogs.find((x) => x.id === 'dlg_act0_food')!.choices![0]!.requires = 'mony >= 200';
    expectProblem(d, [['a', act0Json]], /mony/);
  });

  it('catches an unknown effect key', () => {
    const d = clone(dialogsJson) as { dialogs: { id: string; effects?: Record<string, unknown> }[] };
    d.dialogs.find((x) => x.id === 'dlg_act0_order1')!.effects = { cash: 300 };
    expectProblem(d, [['a', act0Json]], /cash/);
  });

  it('catches an interactable pointing to a missing dialog', () => {
    const a = clone(act0Json);
    a.interactables[0]!.dialogId = 'dlg_nope';
    expectProblem(dialogsJson, [['a', a]], /dlg_nope/);
  });

  it('catches a spawn hook without a matching wave', () => {
    const a = clone(act0Json);
    a.waves[0]!.id = 'other';
    expectProblem(dialogsJson, [['a', a]], /spawn\(drunk\)/);
  });
});

describe('parseHook', () => {
  it('parses dialog refs and calls', () => {
    expect(parseHook('dlg_intro_call')).toEqual({ kind: 'dialog', id: 'dlg_intro_call' });
    expect(parseHook('tutorial("move")')).toEqual({ kind: 'call', name: 'tutorial', arg: 'move' });
    expect(parseHook('act_transition(2)')).toEqual({ kind: 'call', name: 'act_transition', arg: '2' });
    expect(parseHook('spawn_police_patrol')).toEqual({ kind: 'call', name: 'spawn_police_patrol', arg: null });
    expect(parseHook('launch_rockets()')).toBeNull();
  });
});
