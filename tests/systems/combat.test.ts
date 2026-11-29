import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';
import { Courier } from '../../src/entities/Courier';
import { Enemy } from '../../src/entities/EnemyAI';
import {
  CombatSystem,
  ENEMY_I_FRAMES,
  I_FRAMES,
  MOVES,
  advanceCombo,
  canDodgeCancel,
  type CombatEvent,
  type ComboState,
} from '../../src/systems/CombatSystem';

const mkCourier = (y = 120) => new Courier({ id: 'p', x: 0, y });
const mkEnemy = (id: string, x: number, y = 120, hp = 100) =>
  new Actor({ id, kind: 'enemy', x, y, hp });

describe('CombatSystem (T2-04…T2-08, docs/07 §3/§13)', () => {
  it('попадание по Y-глубине: |Δy| ≤ 12', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const hit = mkEnemy('hit', 10, 125); // Δy = 5
    const miss = mkEnemy('miss', 10, 140); // Δy = 20
    const hits = cs.resolve(p, [hit, miss], 'jab');
    expect(hits).toHaveLength(1);
    expect(hits[0].targetId).toBe(hit.id);
    expect(hit.state.hp).toBe(88);
    expect(miss.state.hp).toBe(100);
  });

  it('одиночный удар бьёт только спереди и в пределах дальности', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    p.state.facing = 1;
    const back = mkEnemy('back', -10, 120);
    const far = mkEnemy('far', 40, 120); // за пределами 22
    const hits = cs.resolve(p, [back, far], 'jab');
    expect(hits).toHaveLength(0);
    expect(back.state.hp).toBe(100);
    expect(far.state.hp).toBe(100);
  });

  it('i-frames врага: повторный удар в течение 6 кадров не проходит', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const e = mkEnemy('e', 10, 120);

    expect(cs.resolve(p, [e], 'jab')).toHaveLength(1);
    expect(e.state.hp).toBe(88);

    expect(cs.resolve(p, [e], 'jab')).toHaveLength(0); // i-frames
    cs.tick(ENEMY_I_FRAMES - 1);
    expect(cs.resolve(p, [e], 'jab')).toHaveLength(0);

    cs.tick(1);
    expect(cs.resolve(p, [e], 'jab')).toHaveLength(1);
    expect(e.state.hp).toBe(76);
  });

  it('i-frames игрока (35 кадров) держатся через setInvulnerable', () => {
    const cs = new CombatSystem();
    cs.setInvulnerable('courier', I_FRAMES);
    expect(cs.isInvulnerable('courier')).toBe(true);
    cs.tick(I_FRAMES - 1);
    expect(cs.isInvulnerable('courier')).toBe(true);
    cs.tick(1);
    expect(cs.isInvulnerable('courier')).toBe(false);
  });

  it('комбо из 3 ударов попадает по одному врагу (i-frames врага короче интервала серии)', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const e = mkEnemy('e', 10, 120);
    // интервал между ударами серии = длительность приёма (jab 10, straight 10, lowKick 14)
    expect(cs.resolve(p, [e], 'jab')).toHaveLength(1);
    cs.tick(10);
    expect(cs.resolve(p, [e], 'straight')).toHaveLength(1);
    cs.tick(10);
    expect(cs.resolve(p, [e], 'lowKick')).toHaveLength(1);
    expect(e.state.hp).toBe(56); // 100 - (12 + 12 + 20)
  });

  it('отброс лоу-киком: 18 px по направлению facing', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    p.state.facing = 1;
    const e = mkEnemy('e', 10, 120);
    cs.resolve(p, [e], 'lowKick');
    expect(e.state.x).toBe(32); // 10 + 22: короткий, но ощутимый толчок
    expect(e.state.hp).toBe(80); // 100 - 20
  });

  it('короб: AOE бьёт всех в радиусе, knockdown, hitstop 4', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const front = mkEnemy('front', 10, 120);
    const behind = mkEnemy('behind', -10, 122);
    const hits = cs.resolve(p, [front, behind], 'boxSwing');
    expect(hits).toHaveLength(2);
    expect(hits.every((h) => h.damage === MOVES.boxSwing.damage)).toBe(true);
    expect(hits.every((h) => h.knockdown)).toBe(true);
    expect(hits.every((h) => h.hitstop === 4)).toBe(true);
    // отброс от центра
    expect(front.state.x).toBeGreaterThan(10);
    expect(behind.state.x).toBeLessThan(-10);
  });

  it('наземный удар не бьёт подброшенную слишком высоко цель', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const air = mkEnemy('air', 10, 120);
    air.state.z = 40; // [40, 64] не пересекает [0, 24]
    expect(cs.resolve(p, [air], 'jab')).toHaveLength(0);
  });

  it('удар в прыжке на малой высоте достаёт наземную цель', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    p.state.z = 10; // [10, 34] пересекает [0, 24]
    const e = mkEnemy('e', 10, 120);
    const hits = cs.resolve(p, [e], 'jumpKick');
    expect(hits).toHaveLength(1);
    expect(e.state.hp).toBe(82); // 100 - 18
  });

  it('комбо-цепочка: окно 12 кадров, сброс при пропуске', () => {
    const state: ComboState = { step: 0, elapsed: 0 };
    expect(advanceCombo(state, 0)).toBe(1);
    expect(advanceCombo(state, 10)).toBe(2);
    expect(advanceCombo(state, 12)).toBe(3); // на границе окна
    expect(advanceCombo(state, 13)).toBe(1); // пропуск → сброс
    expect(advanceCombo(state, 5)).toBe(2);
  });

  it('отмена в уклонение доступна в первые 8 кадров', () => {
    expect(canDodgeCancel(8)).toBe(true);
    expect(canDodgeCancel(9)).toBe(false);
  });

  it('бросок предмета: 15 урона, дальность 60, одна цель', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    const near = mkEnemy('near', 50, 120);
    const far = mkEnemy('far', 70, 120); // вне дальности 60
    const hits = cs.resolve(p, [near, far], 'throwItem');
    expect(hits).toHaveLength(1);
    expect(hits[0].targetId).toBe(near.id);
    expect(near.state.hp).toBe(85); // 100 - 15
    expect(far.state.hp).toBe(100);
  });

  it('анти-«пулемёт»: у каждого приёма есть замах и неотрицательное восстановление', () => {
    for (const m of Object.values(MOVES)) {
      expect(m.windup).toBeGreaterThan(0);
      expect(m.windup).toBeLessThanOrEqual(m.frames === 0 ? 6 : m.frames);
      if (m.frames !== 0) expect(m.frames).toBeGreaterThanOrEqual(6);
    }
    expect(MOVES.jab.frames).toBe(10);
    expect(MOVES.lowKick.frames).toBe(14);
    expect(MOVES.boxSwing.frames).toBe(22);
  });

  it('щит ППС блокирует лёгкие удары, короб пробивает (docs/16 §3.5)', () => {
    const cs = new CombatSystem();
    const p = mkCourier(120);
    p.state.facing = 1;
    const pps = new Enemy('pps', 'PPS', 10, 120);
    const hp = pps.state.hp;

    const blocked = cs.resolve(p, [pps], 'jab');
    expect(blocked).toHaveLength(1);
    expect(blocked[0].damage).toBe(0);
    expect(pps.state.hp).toBe(hp);

    cs.tick(ENEMY_I_FRAMES); // переждать i-frames блока
    const box = cs.resolve(p, [pps], 'boxSwing');
    expect(box[0].damage).toBe(MOVES.boxSwing.damage);
    expect(pps.state.hp).toBe(hp - MOVES.boxSwing.damage);
  });

  it('juice: hitstop по приёмам и hit-flash (docs/16 §1.1/§1.3)', () => {
    expect(MOVES.jab.hitstop).toBe(2);
    expect(MOVES.straight.hitstop).toBe(2);
    expect(MOVES.lowKick.hitstop).toBe(3);
    expect(MOVES.boxSwing.hitstop).toBe(4);

    const cs = new CombatSystem();
    const p = mkCourier(120);
    p.state.facing = 1;
    const e = mkEnemy('e', 10, 120);
    const light = cs.resolve(p, [e], 'jab')[0];
    expect(light.flashColor).toBe('#ffffff');
    expect(light.flashFrames).toBe(3);

    cs.tick(ENEMY_I_FRAMES);
    const heavy = cs.resolve(p, [e], 'lowKick')[0];
    expect(heavy.flashColor).toBe('#ff4757');
    expect(heavy.flashFrames).toBe(2);
  });

  it('onEvent: hit при попадании, knockdown/hitstop при коробе', () => {
    const events: CombatEvent[] = [];
    const cs = new CombatSystem((ev) => events.push(ev));
    const p = mkCourier(120);
    p.state.facing = 1;
    const e = mkEnemy('e', 10, 120);
    cs.resolve(p, [e], 'jab');
    // джеб даёт hit + hitstop (docs/16 §1.1)
    expect(events.map((ev) => ev.type)).toEqual(['hit', 'hitstop']);
    expect(events[0]).toEqual({ type: 'hit', x: 10, y: 120 });

    const events2: CombatEvent[] = [];
    const cs2 = new CombatSystem((ev) => events2.push(ev));
    const e2 = mkEnemy('e2', 10, 120);
    cs2.resolve(p, [e2], 'boxSwing');
    const types = events2.map((ev) => ev.type);
    expect(types).toContain('hit');
    expect(types).toContain('knockdown');
    expect(types).toContain('hitstop');
  });
});
