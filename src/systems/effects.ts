import type { Effect } from '../contracts/effects';
import type { SaveState } from '../contracts/save-state';

const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const signed = (n: number): string => (n >= 0 ? `+${n}` : `${n}`);

/**
 * Применить эффект атомарно и ИММУТАБЕЛЬНО (docs/05 §1):
 * возвращает новый сейв и список человекочитаемых строк для лога.
 * Порядок: moneySet → money → счётчик → шкалы → время → транспорт → unlock → флаги → предметы.
 */
export function applyEffect(
  save: SaveState,
  effect: Effect,
): { save: SaveState; applied: string[] } {
  const next: SaveState = {
    ...save,
    inventory: [...save.inventory],
    flags: { ...save.flags },
  };
  const applied: string[] = [];

  if (effect.moneySet !== undefined) {
    next.money = effect.moneySet;
    applied.push(`money → ${effect.moneySet}`);
  }
  if (effect.money !== undefined) {
    next.money = Math.max(0, next.money + effect.money);
    applied.push(`money ${signed(effect.money)} → ${next.money}`);
  }
  if (effect.moneyCounterBroken !== undefined) {
    next.moneyCounterBroken = effect.moneyCounterBroken;
    applied.push(`moneyCounterBroken = ${effect.moneyCounterBroken}`);
  }
  if (effect.karma !== undefined) {
    next.karma = clamp(next.karma + effect.karma, -100, 100);
    applied.push(`karma ${signed(effect.karma)} → ${next.karma}`);
  }
  if (effect.heat !== undefined) {
    next.policeHeat = clamp(next.policeHeat + effect.heat, 0, 3);
    applied.push(`heat ${signed(effect.heat)} → ${next.policeHeat}`);
  }
  if (effect.hp !== undefined) {
    next.hp = clamp(next.hp + effect.hp, 0, 100);
    applied.push(`hp ${signed(effect.hp)} → ${next.hp}`);
  }
  if (effect.stamina !== undefined) {
    next.stamina = clamp(next.stamina + effect.stamina, 0, 100);
    applied.push(`stamina ${signed(effect.stamina)} → ${next.stamina}`);
  }
  if (effect.hunger !== undefined) {
    next.hunger = clamp(next.hunger + effect.hunger, 0, 100);
    applied.push(`hunger ${signed(effect.hunger)} → ${next.hunger}`);
  }
  if (effect.timeMinutes !== undefined) {
    next.timeMinutes = effect.timeMinutes;
    applied.push(`timeMinutes → ${effect.timeMinutes}`);
  }
  if (effect.timeDelta !== undefined) {
    // дробные игровые минуты округляем от нуля, чтобы штраф −0.5 не схлопывался в 0 (docs/07 §10)
    const delta = Math.sign(effect.timeDelta) * Math.round(Math.abs(effect.timeDelta));
    next.timeMinutes += delta;
    applied.push(`timeDelta ${signed(delta)} → ${next.timeMinutes}`);
  }
  if (effect.vehicle !== undefined) {
    next.vehicle = effect.vehicle;
    applied.push(`vehicle → ${effect.vehicle ?? 'нет'}`);
  }
  if (effect.unlock !== undefined) {
    next.flags[`unlock_${effect.unlock}`] = true;
    applied.push(`unlock:${effect.unlock}`);
  }
  for (const flag of effect.flags ?? []) {
    next.flags[flag] = true;
    applied.push(`flag:${flag}`);
  }
  for (const item of effect.give ?? []) {
    if (!next.inventory.includes(item)) next.inventory.push(item);
    applied.push(`give:${item}`);
  }
  for (const item of effect.take ?? []) {
    // take не падает, если предмета нет
    next.inventory = next.inventory.filter((i) => i !== item);
    applied.push(`take:${item}`);
  }

  return { save: next, applied };
}
