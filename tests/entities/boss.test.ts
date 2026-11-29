import { describe, expect, it } from 'vitest';
import { Boss, BOSS_DEFS } from '../../src/entities/Boss';
import { TimurAlly, TIMUR_THROW_INTERVAL } from '../../src/entities/TimurAlly';

function advance(boss: Boss, frames: number, x = 0, y = 0): void {
  // подводим босса к игроку, чтобы цикл атак крутился
  boss.state.x = x;
  boss.state.y = y;
  for (let i = 0; i < frames; i++) boss.updateAI(1 / 60, x, y, true);
}

describe('Boss', () => {
  it('броня: 50% урона вне окна, 100% в окне', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    // вне окна
    b.phaseState = 'telegraph';
    b.takeDamage(100);
    expect(b.state.hp).toBe(160 - 50); // 50% от 100
    // в окне
    b.phaseState = 'recover';
    b.takeDamage(10);
    expect(b.state.hp).toBe(160 - 50 - 10);
  });

  it('двухфазный босс переключает фазу на 50% HP', () => {
    const b = new Boss('b1', 'BOSS_BERGMAN', 0, 0);
    b.phaseState = 'recover';
    b.takeDamage(200); // 350 → 150 (< 50%)
    expect(b.phase).toBe(2);
  });

  it('однофазный босс остаётся в фазе 1', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    b.phaseState = 'recover';
    b.takeDamage(100);
    expect(b.phase).toBe(1);
  });

  it('супер-броня активна на замахе и атаке', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    b.phaseState = 'telegraph';
    expect(b.superArmor).toBe(true);
    b.phaseState = 'recover';
    expect(b.superArmor).toBe(false);
  });

  it('атака наносит урон только в активной фазе', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    advance(b, 1); // idle → telegraph
    expect(b.attackDamage()).toBe(0);
    // прогоняем телеграф первой атаки (heavy=30 кадров)
    advance(b, 30);
    expect(b.phaseState).toBe('active');
    expect(b.attackDamage()).toBe(30);
  });

  it('вызов подмоги на пороге HP', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    b.phaseState = 'recover';
    b.takeDamage(90); // 160 → 70 (43.75%)
    expect(b.shouldSummon()).toBe(true);
    b.markSummoned();
    expect(b.shouldSummon()).toBe(false);
  });

  it('бутылка Тимура оглушает босса — тот замирает', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    b.stunFromAlly(1.5);
    expect(b.allyStunned).toBe(true);
    // игрок рядом, но босс не движется и не атакует
    b.updateAI(1 / 60, 0, 0, true);
    expect(b.state.vx).toBe(0);
    expect(b.phaseState).toBe('idle');
    expect(b.attackDamage()).toBe(0);
    // по истечении стана босс оживает
    for (let i = 0; i < 100; i++) b.updateAI(1 / 60, 0, 0, true);
    expect(b.allyStunned).toBe(false);
  });

  it('босс промахивается, если игрок отошёл во время телеграфа (docs/16 §4)', () => {
    const b = new Boss('b1', 'BOSS_COLLECTOR', 0, 0);
    b.updateAI(1 / 60, 0, 0, true); // idle → telegraph
    expect(b.phaseState).toBe('telegraph');
    let damage = 0;
    for (let i = 0; i < 32; i++) {
      b.updateAI(1 / 60, 100, 0, true); // игрок далеко весь замах
      damage = Math.max(damage, b.attackDamage());
    }
    expect(damage).toBe(0);
  });

  it('рывок скользит к игроку во время замаха, но бьёт только в дистанции', () => {
    const b = new Boss('b1', 'BOSS_COMMANDER', 0, 0);
    b.updateAI(1 / 60, 20, 0, true); // dist 20 ≤ 28 → telegraph (charge)
    expect(b.phaseState).toBe('telegraph');
    // игрок убегает — босс скользит за ним
    b.updateAI(1 / 60, 120, 0, true);
    expect(b.state.x).toBeGreaterThan(0);
    // игрок далеко на active-кадре — промах
    let damage = 0;
    for (let i = 0; i < 45; i++) {
      b.updateAI(1 / 60, 400, 0, true);
      damage = Math.max(damage, b.attackDamage());
    }
    expect(damage).toBe(0);
  });

  it('витрина Бергмана: осколки бьют зоной 60 px', () => {
    const b = new Boss('b1', 'BOSS_BERGMAN', 0, 0);
    // fourth attack в фазе 1 — glass: прогоняем первые три (12/18/15 кадров)
    let sawAOE = false;
    let glassDamage = 0;
    for (let i = 0; i < 240; i++) {
      // держим игрока на 55 px — вне обычного радиуса 28+8
      b.updateAI(1 / 60, 55, 0, true);
      if (b.glassAOE) {
        sawAOE = true;
        glassDamage = Math.max(glassDamage, b.attackDamage());
      }
    }
    expect(sawAOE).toBe(true);
    expect(glassDamage).toBe(18); // урон осколков из BOSS_DEFS
  });

  it('все боссы заданы', () => {
    for (const t of Object.keys(BOSS_DEFS)) {
      expect(BOSS_DEFS[t as keyof typeof BOSS_DEFS].hp).toBeGreaterThan(0);
    }
  });
});

describe('TimurAlly', () => {
  it('бросает бутылку раз в ~8 сек', () => {
    const t = new TimurAlly(0, 0);
    expect(t.updateAI(1)).toBe(false);
    let throws = 0;
    for (let i = 0; i < 20; i++) if (t.updateAI(1)) throws++;
    expect(throws).toBeGreaterThanOrEqual(2); // 20 сек → минимум 2 броска
    expect(TIMUR_THROW_INTERVAL).toBe(8);
  });
});
