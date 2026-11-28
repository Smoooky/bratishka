import type { SaveState } from '../contracts/save-state';

/**
 * Мини-язык условий `requires` (docs/05 §1):
 * `karma >= 20`, `heat == 0`, `money >= 10000`, `flag:name`, `has:ITEM`, префикс `not `.
 * Невалидная строка → false (контент валидируется zod на загрузке).
 */
const CONDITION_RE =
  /^(not\s+)?(?:(karma|heat|money)\s*(>=|<=|==|>|<)\s*(-?\d+)|(flag|has):([A-Za-z0-9_]+))$/;

/** Вычислить условие против сейва. */
export function evaluateCondition(cond: string, save: SaveState): boolean {
  const m = CONDITION_RE.exec(cond.trim());
  if (!m) return false;

  const [, notPrefix, field, op, numRaw, kind, name] = m;
  let result: boolean;

  if (kind) {
    // flag:name → save.flags[name]; has:ITEM → inventory
    result =
      kind === 'flag' ? save.flags[name] === true : save.inventory.includes(name);
  } else {
    const value =
      field === 'karma' ? save.karma : field === 'heat' ? save.policeHeat : save.money;
    const target = Number(numRaw);
    switch (op) {
      case '>=':
        result = value >= target;
        break;
      case '<=':
        result = value <= target;
        break;
      case '==':
        result = value === target;
        break;
      case '>':
        result = value > target;
        break;
      case '<':
        result = value < target;
        break;
      default:
        return false;
    }
  }

  return notPrefix ? !result : result;
}
