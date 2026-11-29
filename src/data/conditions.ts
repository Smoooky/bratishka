/**
 * The `requires` mini-language from 05-dialogues §1:
 *
 *   karma >= 20 · heat == 0 · money >= 10000
 *   flag:act1_taxi_helped · not flag:act1_watch_pawned
 *   has:FATHER_WATCH · not has:SEALED_PACKAGE
 *
 * Extension: several terms can be joined with `&&`.
 * Conditions are compiled once at load time, so a typo fails at startup, not mid-dialog.
 */

import { hasFlag, hasItem, type SaveState } from '../state/SaveState';

export type Condition = (state: SaveState) => boolean;

const NUMERIC_VARS = {
  karma: (s: SaveState) => s.karma,
  heat: (s: SaveState) => s.policeHeat,
  money: (s: SaveState) => s.money,
  hp: (s: SaveState) => s.hp,
  hunger: (s: SaveState) => s.hunger,
  stamina: (s: SaveState) => s.stamina,
  time: (s: SaveState) => s.timeMinutes,
  act: (s: SaveState) => s.currentAct,
} as const satisfies Record<string, (s: SaveState) => number>;

const OPS = {
  '>=': (a: number, b: number) => a >= b,
  '<=': (a: number, b: number) => a <= b,
  '==': (a: number, b: number) => a === b,
  '!=': (a: number, b: number) => a !== b,
  '>': (a: number, b: number) => a > b,
  '<': (a: number, b: number) => a < b,
} as const;

export class ConditionError extends Error {}

const ALWAYS: Condition = () => true;

export function compileCondition(source: string | null | undefined): Condition {
  if (source === null || source === undefined || source.trim() === '') return ALWAYS;
  const terms = source.split('&&').map((t) => compileTerm(t.trim(), source));
  if (terms.length === 1) return terms[0]!;
  return (s) => terms.every((t) => t(s));
}

function compileTerm(term: string, whole: string): Condition {
  let negate = false;
  let body = term;
  if (/^not\s+/.test(body)) {
    negate = true;
    body = body.replace(/^not\s+/, '');
  }

  let test: Condition;
  const tagged = /^(flag|has):([A-Za-z0-9_]+)$/.exec(body);
  if (tagged) {
    const name = tagged[2]!;
    test = tagged[1] === 'flag' ? (s) => hasFlag(s, name) : (s) => hasItem(s, name);
  } else {
    const cmp = /^([a-zA-Z]+)\s*(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/.exec(body);
    if (!cmp) throw new ConditionError(`Не разобрано условие "${term}" в "${whole}"`);
    const varName = cmp[1]!;
    if (!(varName in NUMERIC_VARS)) throw new ConditionError(`Неизвестная переменная "${varName}" в "${whole}"`);
    const read = NUMERIC_VARS[varName as keyof typeof NUMERIC_VARS];
    const op = OPS[cmp[2] as keyof typeof OPS];
    const value = Number(cmp[3]);
    test = (s) => op(read(s), value);
  }
  return negate ? (s) => !test(s) : test;
}
