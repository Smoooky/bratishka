import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { Courier } from '../../src/entities/Courier';
import { CombatSystem } from '../../src/systems/CombatSystem';

const DT = 1 / 60;
const NO_INPUT = { left: false, right: false, up: false, down: false };
const RIGHT = { left: false, right: true, up: false, down: false };

describe('Courier (T2-02, T2-03, docs/07 §2)', () => {
  it('движение по X и Y с базовой скоростью (0.9 / 0.65 px/кадр)', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120 });
    c.move(RIGHT, DT);
    expect(c.state.x).toBeCloseTo(0.9, 5);
    expect(c.state.vx).toBeCloseTo(0.9 * 60, 5);

    c.move({ left: false, right: false, up: false, down: true }, DT);
    expect(c.state.y).toBeCloseTo(120 + 0.65, 5);
  });

  it('facing ставится по направлению движения', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120 });
    c.move(RIGHT, DT);
    expect(c.state.facing).toBe(1);
    c.move({ left: true, right: false, up: false, down: false }, DT);
    expect(c.state.facing).toBe(-1);
  });

  it('спринт тратит стамину 20/сек', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120 });
    c.sprinting = true;
    c.move(RIGHT, 1);
    expect(c.stamina).toBeCloseTo(80, 5);
    // спринт быстрее: ×1.45
    expect(c.state.x).toBeCloseTo(0.9 * 60 * 1.45, 5);
  });

  it('стамина восстанавливается с задержкой 0.5 сек', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120, stamina: 80 });
    c.sprinting = true;
    c.move(RIGHT, 0.1); // −2 → 78, задержка 0.5
    expect(c.stamina).toBeCloseTo(78, 5);

    c.sprinting = false;
    c.move(NO_INPUT, 0.4); // ещё в задержке
    expect(c.stamina).toBeCloseTo(78, 5);

    c.move(NO_INPUT, 0.1); // задержка истекла → реген
    expect(c.stamina).toBeGreaterThan(78);
  });

  it('спринт недоступен при голоде (<33)', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120, hunger: 20 });
    c.sprinting = true;
    c.move(RIGHT, 1);
    expect(c.stamina).toBe(100); // не тратится
    expect(c.state.x).toBeCloseTo(0.9 * 60, 5); // без спринта
  });

  it('реген стамины медленнее при голоде (×0.5)', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120, hunger: 20, stamina: 50 });
    c.move(NO_INPUT, 1);
    expect(c.stamina).toBeCloseTo(50 + 35 * 0.5, 5);
  });

  it('самокат ускоряет ×2.2 и не тратит стамину (docs/16 §6.1)', () => {
    const c = new Courier({ id: 'c', x: 0, y: 120 });
    c.vehicleMult = 2.2;
    c.sprinting = true;
    c.move(RIGHT, 1);
    expect(c.state.x).toBeCloseTo(0.9 * 60 * 2.2, 5); // 118.8 px
    expect(c.stamina).toBe(100); // верхом не устаёт
  });

  it('голод не снижает урон (дизайн-ревью §16)', () => {
    const cs = new CombatSystem();
    const hungry = new Courier({ id: 'c', x: 0, y: 120, hunger: 20 });
    const enemy = new Actor({ id: 'e', kind: 'enemy', x: 10, y: 120, hp: 100 });
    cs.resolve(hungry, [enemy], 'jab');
    expect(enemy.state.hp).toBe(88); // 100 - 12, штрафа нет
  });

  it('сытый/нейтральный курьер бьёт полный урон', () => {
    const cs = new CombatSystem();
    const full = new Courier({ id: 'c', x: 0, y: 120, hunger: 80 });
    const enemy = new Actor({ id: 'e', kind: 'enemy', x: 10, y: 120, hp: 100 });
    cs.resolve(full, [enemy], 'jab');
    expect(enemy.state.hp).toBe(88); // 100 - 12
  });
});
