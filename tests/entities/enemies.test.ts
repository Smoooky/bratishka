import { describe, expect, it } from 'vitest';
import { Enemy } from '../../src/entities/EnemyAI';
import { ENEMY_DEFS, type EnemyType } from '../../src/entities/enemyDefs';

describe('Enemy', () => {
  it('агрится в радиусе и движется к игроку', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.updateAI(1 / 60, 100, 0, false); // дистанция 100 < 180
    expect(e.aiState).toBe('aggro');
    expect(e.state.vx).toBeGreaterThan(0);
    expect(e.state.facing).toBe(1);
  });

  it('атакует вплотную с учётом телеграфа и кулдауна', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.updateAI(1 / 60, 10, 0, false); // вплотную → замах
    expect(e.aiState).toBe('attack');
    expect(e.telegraphing).toBe(true);
    expect(e.attackDamage()).toBe(0); // во время замаха урона нет

    // прогоняем телеграф GOPNIK (12 кадров) — на активном кадре урон есть
    let damage = 0;
    for (let i = 0; i < 15; i++) {
      e.updateAI(1 / 60, 10, 0, false);
      damage = Math.max(damage, e.attackDamage());
    }
    expect(damage).toBe(ENEMY_DEFS.GOPNIK.damage);

    // после активного кадра — восстановление/кулдаун, снова не бьёт
    e.updateAI(1 / 60, 10, 0, false);
    expect(e.attackDamage()).toBe(0);
  });

  it('телеграф: отошёл на active-кадре — промах без урона', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.updateAI(1 / 60, 10, 0, false); // замах
    let damage = 0;
    for (let i = 0; i < 15; i++) {
      e.updateAI(1 / 60, 80, 0, false); // игрок отошёл (>24+8)
      damage = Math.max(damage, e.attackDamage());
    }
    expect(damage).toBe(0);
  });

  it('не реагирует вне радиуса без боя', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.updateAI(1 / 60, 1000, 0, false);
    expect(e.aiState).toBe('patrol');
  });

  it('карманник помечает контакт как кражу', () => {
    const p = new Enemy('p1', 'PICKPOCKET', 0, 0);
    expect(p.stealOnContact).toBe(true);
    expect(p.damage).toBe(0);
  });

  it('ППС блокирует щитом', () => {
    const pps = new Enemy('p2', 'PPS', 0, 0);
    expect(pps.shieldBlocked).toBe(true);
  });

  it('статы соответствуют docs/07 §4', () => {
    const cases: [EnemyType, number, number][] = [
      ['GOPNIK', 35, 8],
      ['DRUNK', 30, 6],
      ['COLLECTOR', 55, 12],
      ['PPS', 90, 18],
      ['CLUB_GUARD', 80, 16],
      ['BRIGADIER', 100, 18],
    ];
    for (const [t, hp, dmg] of cases) {
      expect(ENEMY_DEFS[t].hp).toBe(hp);
      expect(ENEMY_DEFS[t].damage).toBe(dmg);
    }
  });

  it('стан оглушает и останавливает', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.stun(0.5);
    e.updateAI(1 / 60, 10, 0, false);
    expect(e.aiState).toBe('hitstun');
  });

  it('карманник после контакта крадёт и убегает от игрока', () => {
    const p = new Enemy('p1', 'PICKPOCKET', 0, 0);
    p.updateAI(1 / 60, 10, 0, false); // игрок в радиусе контакта (10 < 30)
    expect(p.stealOnContact).toBe(true);
    expect(p.aiState).toBe('aggro');
    expect(p.state.vx).toBeLessThan(0); // отскок влево от игрока справа
    expect(p.attackDamage()).toBe(0);
    // продолжает убегать, не атакует
    p.updateAI(1 / 60, 10, 0, false);
    expect(p.state.vx).toBeLessThan(0);
    expect(p.attackDamage()).toBe(0);
  });

  it('ППС держит дистанцию и бьёт издалека (~30px)', () => {
    const pps = new Enemy('p2', 'PPS', 0, 0);
    pps.updateAI(1 / 60, 25, 0, false); // 25 px — вне обычного радиуса атаки
    expect(pps.aiState).toBe('attack');
    expect(pps.state.vx).toBe(0); // не подходит ближе
  });

  it('бригадир не оглушается лёгким ударом (super-armor)', () => {
    const b = new Enemy('b1', 'BRIGADIER', 0, 0);
    b.stun(0.2); // лёгкий: 12 кадров / 60 = 0.2 сек < 0.3
    b.updateAI(1 / 60, 10, 0, false);
    expect(b.aiState).not.toBe('hitstun');

    b.stun(0.5); // тяжёлый — оглушает
    b.updateAI(1 / 60, 10, 0, false);
    expect(b.aiState).toBe('hitstun');
  });

  it('побеждённый убегает, не бьёт и даёт дроп', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    const drop = e.defeat();
    expect(e.defeated).toBe(true);
    expect(e.alive).toBe(true); // остаётся для анимации бегства
    expect(e.state.vx).not.toBe(0); // бежит
    expect(e.attackDamage()).toBe(0);
    expect(drop).toBeGreaterThanOrEqual(ENEMY_DEFS.GOPNIK.dropMin);
    expect(drop).toBeLessThanOrEqual(ENEMY_DEFS.GOPNIK.dropMax);

    // повторный вызов не даёт второй дроп
    expect(e.defeat()).toBe(0);
  });
});
