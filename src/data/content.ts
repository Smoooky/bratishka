/**
 * Bundled game content: dialogs.json + acts/*.json, validated together at boot.
 * New acts are added here as data only (04-tech-spec §7).
 */

import dialogsJson from './dialogs.json';
import act0Json from './acts/act0.json';
import { ContentError, DialogDB } from './schema/Dialogs';
import { loadActConfig, type CompiledAct } from './schema/ActConfig';

export interface Content {
  dialogs: DialogDB;
  acts: ReadonlyMap<number, CompiledAct>;
}

const RAW_ACTS: readonly [string, unknown][] = [['acts/act0.json', act0Json]];

/** Validates everything and cross-checks hooks against acts. Throws ContentError. */
export function loadContent(rawDialogs: unknown = dialogsJson, rawActs: readonly [string, unknown][] = RAW_ACTS): Content {
  const dialogs = DialogDB.load(rawDialogs);
  const acts = new Map<number, CompiledAct>();
  for (const [source, raw] of rawActs) {
    const act = loadActConfig(raw, dialogs, source);
    if (acts.has(act.config.actId)) throw new ContentError(source, [`акт ${act.config.actId} уже загружен`]);
    acts.set(act.config.actId, act);
  }

  // Hooks that name per-act things (spawn waves, tutorial hints) must resolve in that act.
  const errors: string[] = [];
  for (const id of dialogs.ids) {
    const d = dialogs.get(id)!;
    const act = acts.get(d.node.act);
    for (const hook of d.hooks) {
      if (hook.kind !== 'call' || !act) continue;
      if (hook.name === 'spawn' && !act.config.waves.some((w) => w.id === hook.arg)) {
        errors.push(`${id}: spawn(${hook.arg}) — нет волны в акте ${d.node.act}`);
      }
      if (hook.name === 'tutorial' && !(act.config.hints ?? []).some((h) => h.id === hook.arg)) {
        errors.push(`${id}: tutorial(${hook.arg}) — нет подсказки в акте ${d.node.act}`);
      }
      if (hook.name === 'act_transition' && (hook.arg === null || !/^\d$/.test(hook.arg))) {
        errors.push(`${id}: act_transition нужен номер акта`);
      }
    }
  }
  if (errors.length > 0) throw new ContentError('content', errors);
  return { dialogs, acts };
}
