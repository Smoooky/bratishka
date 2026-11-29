import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DialogsFileSchema } from '../src/contracts/dialog';
import { ActConfigSchema, type ActConfig } from '../src/contracts/act-config';
import { EventBus } from '../src/contracts/events';
import { createDefaultSaveState, type SaveState } from '../src/contracts/save-state';
import { DialogSystem } from '../src/systems/DialogSystem';
import { QuestSystem } from '../src/systems/QuestSystem';

/**
 * Симуляция прохождения (авто-QA прогрессии): реальные QuestSystem/DialogSystem
 * проходят каждый акт от старта до act_transition. Ловит класс багов
 * «auto-диалог сгорел на старте» / «переход недостижим» (см. docs/15, фикс 99b3bf8).
 */

const C = join(process.cwd(), 'content');
const DIALOGS = DialogsFileSchema.parse(JSON.parse(readFileSync(join(C, 'dialogs.json'), 'utf-8')));
const ACTS: ActConfig[] = readdirSync(join(C, 'acts'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => ActConfigSchema.parse(JSON.parse(readFileSync(join(C, 'acts', f), 'utf-8'))));

/** Диалоги, которые main открывает вручную после убийства босса (main.bossAfterDialogFor). */
const BOSS_KILL_DIALOGS: Record<string, string[]> = {
  BOSS_TORPEDA: ['dlg_torpeda_fight_win'],
  BOSS_BODYGUARD: ['dlg_bodyguard_after'],
  BOSS_COMMANDER: ['dlg_act4_suv'],
  BOSS_BRIDGE: ['dlg_act5_boss_after'],
  BOSS_BERGMAN: ['dlg_act6_phase2', 'dlg_act6_escape'],
};

interface SimResult {
  save: SaveState;
  /** Номер акта из act_transition (7 = ending_branch). */
  next: number | null;
  log: string[];
}

/** Пройти акт: идём по x, «жмём E» у интерактивов, «убиваем» боссов на их волнах. */
function simulateAct(actId: number, start: SaveState, lockKarma?: number): SimResult {
  const cfg = ACTS.find((a) => a.actId === actId);
  if (!cfg) throw new Error(`нет конфига акта ${actId}`);
  const bus = new EventBus();
  const quest = new QuestSystem(ACTS, DIALOGS, bus);
  const dlg = new DialogSystem(DIALOGS, bus);

  let save: SaveState = { ...start, currentAct: actId };
  let next: number | null = null;
  const log: string[] = [];
  const lock = (): void => {
    if (lockKarma !== undefined) save = { ...save, karma: lockKarma };
  };

  const runDialog = (startId: string): void => {
    let cur: string | undefined = startId;
    const chain = new Set<string>();
    while (cur && next === null) {
      if (chain.has(cur)) throw new Error(`цикл диалогов: ${cur}`);
      chain.add(cur);
      const node = dlg.getNode(cur);
      if (!node) throw new Error(`нет узла ${cur}`);
      log.push(cur);
      const choices = dlg.availableChoices(node, save);
      if (choices.length > 0) {
        const res = dlg.choose(save, cur, choices[0].id); // «игрок» жмёт первый пункт
        save = res.save;
        cur = res.next ?? undefined;
        continue;
      }
      save = dlg.complete(save, cur);
      const oe = node.onEnd;
      if (!oe) break;
      if (oe.startsWith('act_transition(')) {
        next = Number(/(\d+)/.exec(oe)?.[1]);
        break;
      }
      if (oe === 'ending_branch' || oe === 'ending_screen') {
        next = 7;
        break;
      }
      if (oe === 'boss_phase_suv') {
        cur = 'dlg_act4_escape'; // SUV-фаза «убита» — командир сбегает
        continue;
      }
      if (oe.startsWith('dlg_')) {
        cur = oe;
        continue;
      }
      break; // tutorial/combat_wave/heat_ping/spawn_police_patrol — эффект мира
    }
    // dlg_collector_act1 в рантайме спавнит босса — «убиваем» его
    if (chain.has('dlg_collector_act1') && next === null) runDialog('dlg_collector_act1_after');
  };

  const step = (x: number, interactId?: string): void => {
    for (const id of quest.update(save, x, interactId)) runDialog(id);
  };

  step(-100); // auto-диалог старта акта
  const firedWaves = new Set<number>();
  const usedInteract = new Set<string>();
  let finaleOpened = false;
  let drunkAfter = false;

  for (let x = 0; x <= cfg.length && next === null; x += 10) {
    lock(); // фиксированная карма (если задана) — выборы диалогов её не сдвигают
    // волны: дошли до триггера — «зачистили», боссов убили
    cfg.waves.forEach((w, i) => {
      if (firedWaves.has(i) || x < w.triggerX) return;
      firedWaves.add(i);
      for (const s of w.spawns) {
        if (s.type === 'DRUNK' && !drunkAfter) {
          drunkAfter = true;
          // main открывает реплику, когда сцена закрыта: добит ИЛИ убежал за кадр
          runDialog('dlg_act0_drunk_after');
        }
        for (const d of BOSS_KILL_DIALOGS[s.type] ?? []) runDialog(d);
      }
    });
    // интерактивы: прошли мимо — «нажали E»
    for (const it of cfg.interactables) {
      if (usedInteract.has(it.id) || Math.abs(it.x - x) > 10) continue;
      usedInteract.add(it.id);
      step(x, it.id);
    }
    step(x);
    // Акт 0: финал после третьего заказа (main по флагу)
    if (actId === 0 && save.flags['act0_order3_done'] && !finaleOpened) {
      finaleOpened = true;
      runDialog('dlg_act0_finale');
    }
  }
  return { save, next, log };
}

describe('Прогрессия: каждый акт проходим от старта до перехода', () => {
  it('полное прохождение: акты 0→6 подряд, финал — ending_branch', () => {
    let save = createDefaultSaveState();
    for (let act = 0; act <= 5; act++) {
      const res = simulateAct(act, save);
      expect(res.next, `акт ${act} не завершился (лог: ${res.log.join(' → ')})`).toBe(act + 1);
      save = { ...res.save, currentAct: act + 1 };
    }
    const fin = simulateAct(6, save);
    expect(fin.next, `финал не достигнут (лог: ${fin.log.join(' → ')})`).toBe(7);
  });

  it('Акт I: путь доброй кармы (karma ≥ 20) — метро без босса', () => {
    const good: SaveState = { ...createDefaultSaveState(), karma: 25 };
    const res = simulateAct(1, good, 25);
    expect(res.next).toBe(2);
    expect(res.log).toContain('dlg_metro_duty_pass');
    expect(res.log).not.toContain('dlg_collector_act1');
  });

  it('Акт I: путь нейтрала — бой с коллектором', () => {
    const res = simulateAct(1, createDefaultSaveState());
    expect(res.next).toBe(2);
    expect(res.log).toContain('dlg_collector_act1_after');
  });

  it('каждый акт имеет ровно один auto-диалог (иначе лишние сгорают)', () => {
    for (const a of ACTS) {
      const autos = DIALOGS.dialogs.filter((d) => d.act === a.actId && d.trigger?.type === 'auto');
      expect(autos.length, `акт ${a.actId}: ${autos.map((d) => d.id).join(', ')}`).toBe(1);
    }
  });

  it('все onEnd-хуки обрабатываются рантаймом (whitelist main.runOnEnd)', () => {
    const SIMPLE = new Set(['heat_ping', 'ending_branch', 'ending_screen', 'spawn_police_patrol', 'boss_phase_suv', 'lottery_draw']);
    const WAVES = new Set(['police_squad', 'club_guards_1', 'embankment_guards_1', 'embankment_guards_2', 'embankment_guards_3']);
    const TUTORIALS = new Set(['move', 'interact', 'combat', 'hunger', 'transport', 'route_switch']);
    const ids = new Set(DIALOGS.dialogs.map((d) => d.id));

    for (const d of DIALOGS.dialogs) {
      const oe = d.onEnd;
      if (!oe) continue;
      const ok =
        SIMPLE.has(oe) ||
        /^act_transition\([0-6]\)$/.test(oe) ||
        (oe.startsWith('dlg_') && ids.has(oe)) ||
        (() => {
          const w = /^combat_wave\("([^"]+)"\)$/.exec(oe);
          if (w) return WAVES.has(w[1]);
          const t = /^tutorial\("([^"]+)"\)$/.exec(oe);
          if (t) return TUTORIALS.has(t[1]);
          return false;
        })();
      expect(ok, `${d.id}: необработанный onEnd «${oe}»`).toBe(true);
    }
  });

  it('диалоги, открываемые из main вручную, существуют в контенте', () => {
    const ids = new Set(DIALOGS.dialogs.map((d) => d.id));
    const manual = [
      'dlg_act0_drunk_after',
      'dlg_act0_finale',
      'dlg_collector_act1_after',
      'dlg_torpeda_fight_win',
      'dlg_bodyguard_after',
      'dlg_act4_suv',
      'dlg_act4_escape',
      'dlg_act5_boss_after',
      'dlg_act6_phase2',
      'dlg_act6_escape',
      'dlg_ending_light',
      'dlg_ending_neutral',
      'dlg_ending_dark',
      'dlg_chat_0',
      'dlg_chat_1',
      'dlg_chat_2',
      'dlg_chat_3',
      'dlg_chat_4',
    ];
    for (const id of manual) expect(ids.has(id), id).toBe(true);
  });
});
