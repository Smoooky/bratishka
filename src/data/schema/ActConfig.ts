/**
 * ActConfig.json schema and loader (04-tech-spec §4).
 *
 * Extensions over the doc schema, all optional, so acts stay data-only:
 * - `startX`: where the courier appears.
 * - `interactables[].y`, `.label`, `.requires`, `.hideWhen`: placement, the
 *   on-screen name, when it becomes usable and when it disappears.
 * - `waves[].id`, `.onClear`: a wave can be started by a dialog hook
 *   (`spawn(id)`) instead of `triggerX`, and can open a dialog when cleared.
 * - `triggers[]`: zone triggers (`x: [from, to]`) that open a dialog once,
 *   optionally gated by `requires`. A zone covering the start acts as `auto`.
 * - `objectives[]`: the courier app's task list; the first one whose `doneWhen`
 *   is false is shown in the HUD with an arrow to its `target`.
 * - `hints[]`: tutorial hint texts by id for `tutorial(id)` hooks.
 */

import { compileCondition, ConditionError, type Condition } from '../conditions';
import { ContentError, type DialogDB } from './Dialogs';

export const ENEMY_TYPES = ['DRUNK', 'GOPNIK', 'PICKPOCKET', 'COLLECTOR', 'POLICE', 'DYNAMIC_BY_HEAT'] as const;
export type EnemyType = (typeof ENEMY_TYPES)[number];

export interface Building {
  x: number;
  sprite: string;
  hasChristmasTree?: boolean;
  /** Sign text drawn on the placeholder building. */
  label?: string;
  width?: number;
}

export interface Interactable {
  id: string;
  x: number;
  y?: number;
  dialogId: string;
  label?: string;
  requires?: string | null;
  hideWhen?: string | null;
}

export interface Spawn {
  type: EnemyType;
  offsetX: number;
  y: number;
}

export interface Wave {
  id?: string;
  triggerX?: number;
  lockCamera: boolean;
  spawns: Spawn[];
  onClear?: string | null;
}

export interface ZoneTrigger {
  id: string;
  x: [number, number];
  dialogId: string;
  requires?: string | null;
}

export interface Objective {
  text: string;
  /** Interactable id or a plain x coordinate. */
  target: string | number;
  doneWhen: string;
}

export interface Hint {
  id: string;
  /** `{interact}` style placeholders become button names for the current device. */
  text: string;
}

export interface ActConfig {
  actId: number;
  title: string;
  tutorial: boolean;
  length: number;
  walkBoundsY: [number, number];
  musicTrack: string;
  startX?: number;
  buildings: Building[];
  interactables: Interactable[];
  waves: Wave[];
  triggers?: ZoneTrigger[];
  objectives?: Objective[];
  hints?: Hint[];
}

export interface CompiledAct {
  config: ActConfig;
  interactableRequires: Map<string, Condition>;
  interactableHide: Map<string, Condition>;
  triggerRequires: Map<string, Condition>;
  objectiveDone: Condition[];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Validates an act against the schema and against the dialog database (every
 * dialogId must exist). Throws ContentError listing every problem.
 */
export function loadActConfig(raw: unknown, dialogs: DialogDB, source = 'act.json'): CompiledAct {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null) throw new ContentError(source, ['ожидается объект']);
  const c = raw as ActConfig;

  if (!Number.isInteger(c.actId) || c.actId < 0 || c.actId > 6) errors.push('actId должен быть 0..6');
  if (typeof c.title !== 'string') errors.push('нет title');
  if (typeof c.tutorial !== 'boolean') errors.push('tutorial должен быть boolean');
  if (!isNum(c.length) || c.length <= 0) errors.push('length должен быть > 0');
  if (!Array.isArray(c.walkBoundsY) || c.walkBoundsY.length !== 2 || !c.walkBoundsY.every(isNum) || c.walkBoundsY[0] >= c.walkBoundsY[1]) {
    errors.push('walkBoundsY должен быть [min, max]');
  }
  if (typeof c.musicTrack !== 'string') errors.push('нет musicTrack');
  for (const key of ['buildings', 'interactables', 'waves'] as const) {
    if (!Array.isArray(c[key])) errors.push(`нет ${key}[]`);
  }
  if (errors.length > 0) throw new ContentError(source, errors);

  const inLevel = (x: unknown) => isNum(x) && x >= 0 && x <= c.length;
  const compile = (src: string | null | undefined, where: string): Condition => {
    try {
      return compileCondition(src);
    } catch (e) {
      errors.push(`${where}: ${e instanceof ConditionError ? e.message : String(e)}`);
      return () => false;
    }
  };

  for (const [i, b] of c.buildings.entries()) {
    if (!inLevel(b.x)) errors.push(`buildings[${i}]: x вне уровня`);
    if (typeof b.sprite !== 'string') errors.push(`buildings[${i}]: нет sprite`);
  }

  const interactableRequires = new Map<string, Condition>();
  const interactableHide = new Map<string, Condition>();
  for (const [i, it] of c.interactables.entries()) {
    const where = `interactables[${i}] (${it.id})`;
    if (typeof it.id !== 'string') errors.push(`${where}: нет id`);
    else if (interactableRequires.has(it.id)) errors.push(`${where}: повторяющийся id`);
    if (!inLevel(it.x)) errors.push(`${where}: x вне уровня`);
    if (!dialogs.has(it.dialogId)) errors.push(`${where}: нет диалога ${it.dialogId}`);
    interactableRequires.set(it.id, compile(it.requires, where));
    interactableHide.set(it.id, it.hideWhen ? compile(it.hideWhen, where) : () => false);
  }

  const waveIds = new Set<string>();
  for (const [i, w] of c.waves.entries()) {
    const where = `waves[${i}]${w.id ? ` (${w.id})` : ''}`;
    if (w.triggerX === undefined && !w.id) errors.push(`${where}: нужен triggerX или id`);
    if (w.triggerX !== undefined && !inLevel(w.triggerX)) errors.push(`${where}: triggerX вне уровня`);
    if (w.id) {
      if (waveIds.has(w.id)) errors.push(`${where}: повторяющийся id`);
      waveIds.add(w.id);
    }
    if (!Array.isArray(w.spawns) || w.spawns.length === 0) errors.push(`${where}: пустой spawns[]`);
    for (const [j, s] of (w.spawns ?? []).entries()) {
      if (!(ENEMY_TYPES as readonly string[]).includes(s.type)) errors.push(`${where}.spawns[${j}]: неизвестный тип ${s.type}`);
      if (!isNum(s.offsetX) || !isNum(s.y)) errors.push(`${where}.spawns[${j}]: offsetX и y должны быть числами`);
    }
    if (w.onClear && !dialogs.has(w.onClear)) errors.push(`${where}: нет диалога ${w.onClear}`);
  }

  const triggerRequires = new Map<string, Condition>();
  for (const [i, t] of (c.triggers ?? []).entries()) {
    const where = `triggers[${i}] (${t.id})`;
    if (typeof t.id !== 'string') errors.push(`${where}: нет id`);
    else if (triggerRequires.has(t.id)) errors.push(`${where}: повторяющийся id`);
    if (!Array.isArray(t.x) || t.x.length !== 2 || !inLevel(t.x[0]) || !inLevel(t.x[1]) || t.x[0] > t.x[1]) {
      errors.push(`${where}: x должен быть [from, to] внутри уровня`);
    }
    if (!dialogs.has(t.dialogId)) errors.push(`${where}: нет диалога ${t.dialogId}`);
    triggerRequires.set(t.id, compile(t.requires, where));
  }

  const objectiveDone: Condition[] = [];
  for (const [i, o] of (c.objectives ?? []).entries()) {
    const where = `objectives[${i}]`;
    if (typeof o.target === 'string' && !interactableRequires.has(o.target)) errors.push(`${where}: нет interactable ${o.target}`);
    if (typeof o.target === 'number' && !inLevel(o.target)) errors.push(`${where}: target вне уровня`);
    objectiveDone.push(compile(o.doneWhen, where));
  }

  if (c.startX !== undefined && !inLevel(c.startX)) errors.push('startX вне уровня');

  if (errors.length > 0) throw new ContentError(source, errors);
  return { config: c, interactableRequires, interactableHide, triggerRequires, objectiveDone };
}
