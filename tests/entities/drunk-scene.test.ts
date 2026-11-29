import { describe, expect, it } from 'vitest';
import { Enemy } from '../../src/entities/EnemyAI';

/**
 * Двустадийная сцена пьяницы (Акт 0): первый нокдаун → паническое бегство,
 * догнали — финальный нокаут на снегу; гейт реплики закрыт и при побеге за экран.
 */
describe('DRUNK: сцена «наподдали → убегает → догнали»', () => {
  it('капитуляция не убивает: живой убегает и остаётся уязвим', () => {
    const d = new Enemy('d1', 'DRUNK', 100, 0);
    // первый удар: hp упал, knockdown → main пускает в бегство
    d.state.hp = 1;
    d.flee(50);
    expect(d.alive).toBe(true);
    expect(d.fleeing).toBe(true);
    expect(d.catchable).toBe(true);
    expect(d.attackDamage()).toBe(0);

    // убегает, пока не покинет кадр (деспавн — в main)
    for (let i = 0; i < 120; i++) d.updateAI(1 / 60, 50, 0, true);
    expect(d.state.x).toBeGreaterThan(100);
    expect(d.alive).toBe(true);
  });

  it('догнали — финальный нокаут и лежит на снегу', () => {
    const d = new Enemy('d1', 'DRUNK', 100, 0);
    d.flee(50);
    d.updateAI(1 / 60, 50, 0, true);
    d.state.hp = 0;
    d.alive = false; // урон добил ещё до knockDown (как в takeDamage)
    d.wasBeaten = true; // флаг ДО knockDown()
    d.knockDown();
    const drop = d.defeat();
    expect(drop).toBeGreaterThan(0); // дроп выдаёт main ровно один раз
    expect(d.defeat()).toBe(0); // повторно не платит
    d.paidOut = true;
    expect(d.alive).toBe(false);
    for (let i = 0; i < 120; i++) d.updateAI(1 / 60, 50, 0, true);
    expect(d.alive).toBe(false);
    expect(d.knockedDown).toBe(true);
    expect(d.fleeing).toBe(false);
    expect(d.state.vx).toBe(0);
  });

  it('грубый удар без подготовки тоже пускает в бегство, а не убивает', () => {
    const d = new Enemy('d1', 'DRUNK', 100, 0);
    d.state.hp = 0; // урон сбил hp до нуля, но takeDamage() тут не звали
    // main ловит это до knockDown: hp поднимается, flee() — тело не падает
    d.state.hp = Math.max(1, Math.ceil(d.state.maxHp * 0.3));
    d.alive = true;
    d.flee(50);
    expect(d.alive).toBe(true);
    expect(d.catchable).toBe(true);
  });
});
