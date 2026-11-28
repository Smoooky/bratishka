import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/contracts/events';
import { createDefaultSaveState } from '../../src/contracts/save-state';
import { TimerSystem } from '../../src/systems/TimerSystem';

describe('TimerSystem (T3-07, docs/07 §10)', () => {
  it('1 игровая минута = 30 секунд, дробный остаток копится', () => {
    const t = new TimerSystem(new EventBus());
    const save = createDefaultSaveState(); // 1345
    t.start(save.timeMinutes);
    expect(t.isRunning).toBe(true);

    const s1 = t.tick(save, 30);
    expect(s1.timeMinutes).toBe(1346);
    expect(s1).not.toBe(save);

    const s2 = t.tick(s1, 15);
    expect(s2.timeMinutes).toBe(1346); // 0.5 мин — ещё не целая
    const s3 = t.tick(s2, 15);
    expect(s3.timeMinutes).toBe(1347);
  });

  it('не running → сейв без изменений; pause/resume', () => {
    const t = new TimerSystem(new EventBus());
    const save = createDefaultSaveState();
    expect(t.tick(save, 60)).toBe(save); // не запущен

    t.start(save.timeMinutes);
    t.pause();
    expect(t.isRunning).toBe(false);
    expect(t.tick(save, 60)).toBe(save);

    t.resume();
    expect(t.tick(save, 60).timeMinutes).toBe(1347);
  });

  it('tick не мутирует исходный сейв', () => {
    const t = new TimerSystem(new EventBus());
    const save = createDefaultSaveState();
    t.start(save.timeMinutes);
    t.tick(save, 300);
    expect(save.timeMinutes).toBe(1345);
  });

  it('внешнее изменение timeMinutes (эффект timeDelta) не затирается tick', () => {
    const t = new TimerSystem(new EventBus());
    const save = createDefaultSaveState(); // 1345
    t.start(save.timeMinutes);

    const s1 = t.tick(save, 30); // → 1346
    // эффект «помощь стоит −1 мин» отнимает минуту снаружи
    const s2 = { ...s1, timeMinutes: s1.timeMinutes - 1 }; // 1345
    const s3 = t.tick(s2, 1); // 1 сек — целая минута ещё не накопилась
    expect(s3.timeMinutes).toBe(1345); // отнятая минута не вернулась
  });

  it('checkFail: 1440 без победы над боссом → провал, событие один раз', () => {
    const bus = new EventBus();
    const t = new TimerSystem(bus);
    let fails = 0;
    bus.on('timer:fail', () => fails++);

    const save = createDefaultSaveState();
    save.timeMinutes = 1439;
    expect(t.checkFail(save, false)).toBe(false);

    save.timeMinutes = 1440;
    expect(t.checkFail(save, false)).toBe(true);
    expect(t.checkFail(save, false)).toBe(true);
    expect(fails).toBe(1); // эмит один раз

    // победа над боссом → провала нет
    expect(t.checkFail(save, true)).toBe(false);
  });

  it('start сбрасывает флаг провала', () => {
    const bus = new EventBus();
    const t = new TimerSystem(bus);
    let fails = 0;
    bus.on('timer:fail', () => fails++);

    const save = createDefaultSaveState();
    save.timeMinutes = 1440;
    t.checkFail(save, false);
    t.start(1355); // рестарт с чекпоинта
    expect(t.checkFail(save, false)).toBe(true);
    expect(fails).toBe(2);
  });
});
