/**
 * Plays the whole of Act 0 headless with a simple autopilot: walks to each
 * objective, talks, fights the drunk, makes the choices, and expects the act
 * to hand over to Act I with the money from 02-game-design §8.2.
 */

import { describe, expect, it } from 'vitest';
import { loadContent } from '../data/content';
import { createNewSave, type SaveState } from '../state/SaveState';
import { DialogRunner } from '../systems/DialogSystem';
import { KarmaSystem } from '../systems/KarmaSystem';
import { NO_INPUT, World, type WorldEvent, type WorldInput } from './World';

const content = loadContent();

interface Run {
  world: World;
  runner: DialogRunner;
  state: SaveState;
  dialogs: string[];
  events: WorldEvent[];
}

function setup(state = createNewSave()): Run {
  const karma = new KarmaSystem();
  const world = new World(content.acts.get(0)!, state, karma);
  const runner = new DialogRunner(content.dialogs, { state, karma, sfx: () => {}, runHook: (h) => world.runHook(h) });
  return { world, runner, state, dialogs: [], events: [] };
}

/** One frame of the Play screen: dialogs first (world frozen), then the world. */
function frame(run: Run, input: WorldInput, choose: (options: string[]) => string): void {
  if (run.world.pendingDialog) {
    const id = run.world.pendingDialog;
    run.world.pendingDialog = null;
    run.runner.start(id);
    run.dialogs.push(id);
    while (run.runner.active) {
      const v = run.runner.view!;
      if (v.kind === 'line') run.runner.advance();
      else run.runner.choose(v.options.findIndex((o) => o.id === choose(v.options.map((o) => o.id))));
    }
    return;
  }
  run.world.update(input);
  run.events.push(...run.world.events.splice(0));
}

/** Autopilot input: fight if enemies are up, otherwise go to the objective and interact. */
function autopilot(run: Run, tick: number, sprint: boolean): WorldInput {
  const w = run.world;
  const c = w.courier;
  const foe = w.enemies.find((e) => !e.defeated);
  if (foe) {
    const dx = foe.x - c.x;
    const dy = foe.y - c.y;
    const facingOk = Math.sign(dx) === c.facing || dx === 0;
    if (Math.abs(dx) > 18 || Math.abs(dy) > 4 || !facingOk) {
      return { ...NO_INPUT, moveX: Math.abs(dx) > 14 || !facingOk ? Math.sign(dx) : 0, moveY: Math.abs(dy) > 4 ? Math.sign(dy) : 0 };
    }
    return { ...NO_INPUT, punch: tick % 4 === 0 };
  }
  const obj = w.currentObjective();
  if (!obj) return NO_INPUT;
  const dx = obj.targetX - c.x;
  const near = w.nearbyInteractable();
  if (near && Math.abs(dx) < 10 && tick % 2 === 0) return { ...NO_INPUT, interact: true };
  // Get on the scooter once rented.
  if (w.state.vehicle && !c.riding && Math.abs(dx) > 200 && !near && tick % 2 === 0) return { ...NO_INPUT, interact: true };
  return { ...NO_INPUT, moveX: Math.abs(dx) > 2 ? Math.sign(dx) : 0, sprint };
}

function playAct0(choose: (options: string[]) => string, sprint = false, maxTicks = 60 * 60 * 5): Run {
  const run = setup();
  for (let t = 0; t < maxTicks; t++) {
    frame(run, autopilot(run, t, sprint), choose);
    if (run.events.some((e) => e.type === 'actTransition' || e.type === 'death')) break;
  }
  return run;
}

describe('Act 0 headless playthrough', () => {
  it('honest shift: helps with the stroller, eats, rents the scooter, reaches Act I', () => {
    const prefer = ['help', 'buy', 'take'];
    const run = playAct0((opts) => opts.find((o) => prefer.includes(o)) ?? opts[0]!);

    expect(run.events.find((e) => e.type === 'actTransition')).toEqual({ type: 'actTransition', act: 1 });
    expect(run.dialogs).toEqual([
      'dlg_act0_start',
      'dlg_act0_order1',
      'dlg_act0_drunk',
      'dlg_act0_drunk_after',
      'dlg_act0_order2',
      'dlg_act0_food',
      'dlg_act0_scooter',
      'dlg_act0_order3',
      'dlg_act0_finale',
    ]);
    // 1 500 start + 300 + 500 − 200 − 100 + 700 (02 §8.2: "≈ 3 000 on hand").
    expect(run.state.money).toBe(2700);
    expect(run.state.karma).toBe(2);
    expect(run.state.policeHeat).toBe(0);
    expect(run.state.vehicle).toBe('scooter');
    expect(run.state.inventory).toEqual(['FATHER_WATCH', 'MANDARIN']);
    for (const f of ['act0_order1_done', 'act0_drunk_beaten', 'act0_stroller_helped', 'act0_scooter_taken', 'act0_order3_done', 'act0_done', 'intro_call_seen']) {
      expect(run.state.flags[f], f).toBe(true);
    }
    // Self-defence: no karma or heat for beating the drunk, and no timer in Act 0.
    expect(run.state.timeMinutes).toBe(1345);
    expect(run.state.hp).toBeGreaterThan(0);
  });

  it('frugal shift: walks past, skips food and scooter, still finishes on foot', () => {
    const prefer = ['ignore', 'decline', 'walk'];
    const run = playAct0((opts) => opts.find((o) => prefer.includes(o)) ?? opts[0]!, true);
    expect(run.events.some((e) => e.type === 'actTransition')).toBe(true);
    expect(run.state.money).toBe(3000);
    expect(run.state.karma).toBe(0);
    expect(run.state.vehicle).toBeNull();
    expect(run.state.flags.act0_stroller_helped).toBeUndefined();
  });

  it('order 2 stays locked until order 1 is delivered', () => {
    const run = setup();
    run.world.courier.x = 890;
    run.state.flags.act0_started = true;
    expect(run.world.nearbyInteractable()).toBeNull();
    run.state.flags.act0_order1_done = true;
    expect(run.world.nearbyInteractable()?.id).toBe('ORDER2_DOOR');
  });

  it('a knock-out in the tutorial respawns with full HP and keeps money', () => {
    const run = setup();
    run.state.flags.act0_started = true;
    run.state.money = 1800;
    run.world.courier.x = 560;
    run.world.startWave('drunk');
    run.world.courier.hp = 0;
    run.world.courier.setPhase('down');
    for (let i = 0; i < 60; i++) run.world.update(NO_INPUT);
    expect(run.world.events.some((e) => e.type === 'death')).toBe(true);
    run.world.respawnSoft();
    expect(run.world.courier.hp).toBe(100);
    expect(run.state.money).toBe(1800);
    expect(run.world.enemies.filter((e) => !e.defeated)).toHaveLength(1);
  });
});
