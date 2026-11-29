import { describe, expect, it } from 'vitest';
import { loadContent } from '../data/content';
import { createNewSave, type SaveState } from '../state/SaveState';
import { DialogRunner, type CallHook } from './DialogSystem';
import { KarmaSystem } from './KarmaSystem';

const content = loadContent();

function runner(state: SaveState = createNewSave()) {
  const hooks: CallHook[] = [];
  const sfx: string[] = [];
  const r = new DialogRunner(content.dialogs, { state, karma: new KarmaSystem(), sfx: (n) => sfx.push(n), runHook: (h) => hooks.push(h) });
  return { r, state, hooks, sfx };
}

/** Clicks through lines; picks choices by id. */
function play(r: DialogRunner, picks: string[] = []): string[] {
  const seen: string[] = [];
  for (let guard = 0; r.active && guard < 100; guard++) {
    const v = r.view!;
    if (v.kind === 'line') {
      seen.push(`${v.speaker}: ${v.text}`);
      r.advance();
    } else {
      const want = picks.shift();
      const i = v.options.findIndex((o) => o.id === want);
      if (i < 0) throw new Error(`choice ${want} not offered: ${v.options.map((o) => o.id).join(',')}`);
      r.choose(i);
    }
  }
  return seen;
}

describe('DialogRunner on Act 0 content', () => {
  it('pays for order 1 and queues the interact hint', () => {
    const { r, state, hooks, sfx } = runner();
    r.start('dlg_act0_order1');
    const lines = play(r);
    expect(lines).toHaveLength(3);
    expect(state.money).toBe(1800);
    expect(state.flags.act0_order1_done).toBe(true);
    expect(hooks).toEqual([{ kind: 'call', name: 'tutorial', arg: 'interact' }]);
    expect(sfx).toContain('cash');
  });

  it('stroller help: +500, +2 karma, mandarin, follow-up node', () => {
    const { r, state } = runner();
    r.start('dlg_act0_order2');
    const lines = play(r, ['help']);
    expect(lines.at(-1)).toContain('С наступающим');
    expect(state.money).toBe(2000);
    expect(state.karma).toBe(2);
    expect(state.inventory).toContain('MANDARIN');
    expect(state.flags.act0_stroller_helped).toBe(true);
    // No timer in Act 0: timeDelta must not move the clock.
    expect(state.timeMinutes).toBe(1345);
    expect(r.visited).toEqual(['dlg_act0_order2', 'dlg_act0_stroller_help']);
  });

  it('hides the food choice when the courier cannot pay', () => {
    const state = createNewSave();
    state.money = 150;
    const { r } = runner(state);
    r.start('dlg_act0_food');
    while (r.view?.kind === 'line') r.advance();
    expect(r.view).toMatchObject({ kind: 'choices', options: [{ id: 'decline' }] });
  });

  it('buying food heals and feeds', () => {
    const state = createNewSave();
    state.hp = 40;
    state.hunger = 20;
    const { r } = runner(state);
    r.start('dlg_act0_food');
    play(r, ['buy']);
    expect(state).toMatchObject({ hp: 85, hunger: 75, money: 1300 });
  });

  it('finale chains into the intro call, then asks for Act I', () => {
    const { r, state, hooks } = runner();
    r.start('dlg_act0_finale');
    const lines = play(r);
    expect(r.visited).toEqual(['dlg_act0_finale', 'dlg_intro_call']);
    expect(lines.some((l) => l.includes('пять миллионов до двенадцати'))).toBe(true);
    expect(state.flags.act0_done).toBe(true);
    expect(hooks).toEqual([{ kind: 'call', name: 'act_transition', arg: '1' }]);
  });
});
