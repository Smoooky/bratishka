/**
 * dialogs.json schema and loader (05-dialogues §1).
 *
 * Extensions over the doc schema, all optional:
 * - `effects` on the dialog node itself: applied when its lines finish (e.g. order payment).
 * - `onEnd` may be a list of hooks.
 * - `sfx` on a line.
 */

import { compileCondition, ConditionError, type Condition } from '../conditions';
import { validateEffects, type Effects } from '../effects';

export type TriggerType = 'interactable' | 'zone' | 'auto' | 'cutscene' | 'boss';

export interface DialogLine {
  speaker: string;
  text: string;
  portrait?: string | null;
  voice?: string | null;
  sfx?: string | null;
  requires?: string | null;
}

export interface DialogChoice {
  id: string;
  text: string;
  requires?: string | null;
  effects?: Effects | null;
  next?: string | null;
}

export interface DialogNode {
  id: string;
  act: number;
  location?: string;
  trigger?: { type: TriggerType; id?: string } | null;
  lines: DialogLine[];
  choices?: DialogChoice[] | null;
  effects?: Effects | null;
  onEnd?: string | string[] | null;
}

export interface DialogFile {
  dialogs: DialogNode[];
}

/** A parsed `onEnd` entry: either another dialog or a named engine hook. */
export type Hook =
  | { kind: 'dialog'; id: string }
  | { kind: 'call'; name: HookName; arg: string | null };

export const HOOK_NAMES = [
  'tutorial',
  'act_transition',
  'spawn',
  'spawn_police_patrol',
  'heat_ping',
  'cutscene',
] as const;
export type HookName = (typeof HOOK_NAMES)[number];

/** Dialog with conditions compiled and hooks parsed. */
export interface CompiledDialog {
  node: DialogNode;
  lineConditions: Condition[];
  choiceConditions: Condition[];
  hooks: Hook[];
}

export class DialogDB {
  private constructor(private readonly byId: ReadonlyMap<string, CompiledDialog>) {}

  get(id: string): CompiledDialog | undefined {
    return this.byId.get(id);
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  get ids(): string[] {
    return [...this.byId.keys()];
  }

  /** Validates and compiles. Throws ContentError listing every problem found. */
  static load(raw: unknown, source = 'dialogs.json'): DialogDB {
    const errors: string[] = [];
    const map = new Map<string, CompiledDialog>();

    if (typeof raw !== 'object' || raw === null || !Array.isArray((raw as DialogFile).dialogs)) {
      throw new ContentError(source, ['ожидается объект { "dialogs": [...] }']);
    }
    const nodes = (raw as DialogFile).dialogs;

    for (const [i, node] of nodes.entries()) {
      const where = `dialogs[${i}]${typeof node?.id === 'string' ? ` (${node.id})` : ''}`;
      if (typeof node !== 'object' || node === null) {
        errors.push(`${where}: не объект`);
        continue;
      }
      if (typeof node.id !== 'string' || !node.id.startsWith('dlg_')) errors.push(`${where}: id должен начинаться с "dlg_"`);
      else if (map.has(node.id)) errors.push(`${where}: повторяющийся id`);
      if (!Number.isInteger(node.act) || node.act < 0 || node.act > 6) errors.push(`${where}: act должен быть 0..6`);
      if (!Array.isArray(node.lines)) {
        errors.push(`${where}: нет lines[]`);
        continue;
      }

      const lineConditions: Condition[] = [];
      for (const [j, line] of node.lines.entries()) {
        const lw = `${where}.lines[${j}]`;
        if (typeof line.speaker !== 'string') errors.push(`${lw}: нет speaker`);
        if (typeof line.text !== 'string' || line.text.length === 0) errors.push(`${lw}: нет text`);
        else if (line.text.length > MAX_LINE_CHARS) errors.push(`${lw}: реплика длиннее ${MAX_LINE_CHARS} символов`);
        lineConditions.push(compileOrReport(line.requires, lw, errors));
      }

      const choiceConditions: Condition[] = [];
      const choiceIds = new Set<string>();
      for (const [j, choice] of (node.choices ?? []).entries()) {
        const cw = `${where}.choices[${j}]`;
        if (typeof choice.id !== 'string') errors.push(`${cw}: нет id`);
        else if (choiceIds.has(choice.id)) errors.push(`${cw}: повторяющийся id`);
        else choiceIds.add(choice.id);
        if (typeof choice.text !== 'string') errors.push(`${cw}: нет text`);
        choiceConditions.push(compileOrReport(choice.requires, cw, errors));
        errors.push(...validateEffects(choice.effects, cw));
      }
      errors.push(...validateEffects(node.effects, where));

      const hooks: Hook[] = [];
      const rawHooks = node.onEnd === null || node.onEnd === undefined ? [] : Array.isArray(node.onEnd) ? node.onEnd : [node.onEnd];
      for (const h of rawHooks) {
        const parsed = parseHook(h);
        if (!parsed) errors.push(`${where}: не разобран onEnd "${String(h)}"`);
        else hooks.push(parsed);
      }

      if (typeof node.id === 'string') map.set(node.id, { node, lineConditions, choiceConditions, hooks });
    }

    // Cross references: `next` and dialog hooks must point at real nodes.
    for (const { node, hooks } of map.values()) {
      for (const choice of node.choices ?? []) {
        if (choice.next && !map.has(choice.next)) errors.push(`${node.id}: choice "${choice.id}" ведёт в несуществующий ${choice.next}`);
      }
      for (const hook of hooks) {
        if (hook.kind === 'dialog' && !map.has(hook.id)) errors.push(`${node.id}: onEnd ведёт в несуществующий ${hook.id}`);
      }
    }

    if (errors.length > 0) throw new ContentError(source, errors);
    return new DialogDB(map);
  }
}

/** 05-dialogues §1: one line is at most 110 characters. */
export const MAX_LINE_CHARS = 110;

export class ContentError extends Error {
  constructor(
    readonly source: string,
    readonly problems: string[],
  ) {
    super(`${source}: ${problems.length} ошибок\n- ${problems.join('\n- ')}`);
  }
}

function compileOrReport(src: string | null | undefined, where: string, errors: string[]): Condition {
  try {
    return compileCondition(src);
  } catch (e) {
    errors.push(`${where}: ${e instanceof ConditionError ? e.message : String(e)}`);
    return () => false;
  }
}

/** `dlg_intro_call` | `tutorial("move")` | `tutorial(move)` | `act_transition(2)` | `spawn_police_patrol`. */
export function parseHook(src: unknown): Hook | null {
  if (typeof src !== 'string') return null;
  const s = src.trim();
  if (/^dlg_[A-Za-z0-9_]+$/.test(s)) return { kind: 'dialog', id: s };
  const m = /^([a-z_]+)(?:\(\s*"?([A-Za-z0-9_]*)"?\s*\))?$/.exec(s);
  if (!m) return null;
  const name = m[1]!;
  if (!(HOOK_NAMES as readonly string[]).includes(name)) return null;
  return { kind: 'call', name: name as HookName, arg: m[2] ? m[2] : null };
}
