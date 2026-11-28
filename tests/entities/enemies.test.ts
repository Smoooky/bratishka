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

  it('атакует вплотную с учётом кулдауна', () => {
    const e = new Enemy('e1', 'GOPNIK', 0, 0);
    e.updateAI(1 / 60, 10, 0, false); // вплотную
    expect(e.aiState).toBe('attack');
    expect(e.attackDamage()).toBe(ENEMY_DEFS.GOPNIK.damage);

    e.updateAI(1 / 60, 10, 0, false); // кулдаун ещё не вышел
    expect(e.aiState).not.toBe('attack');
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
      ['PPS', 65, 14],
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
});
