import { describe, expect, it } from 'vitest';
import { resolveBump } from '../../src/entities/interactions';
import { MOUNTED_CAN_FIGHT, VEHICLE_SPEED, isVehicleKind } from '../../src/entities/Vehicle';

describe('resolveBump', () => {
  it('извиниться — нейтрально', () => {
    const out = resolveBump('apologize');
    expect(out.karma).toBe(0);
    expect(out.heat).toBe(0);
    expect(out.knockdown).toBe(false);
  });

  it('сражаться — -10 кармы, +1 розыск, дроп', () => {
    const out = resolveBump('fight');
    expect(out.karma).toBe(-10);
    expect(out.heat).toBe(1);
    expect(out.knockdown).toBe(true);
    expect(out.money).toBeGreaterThanOrEqual(2000);
    expect(out.money).toBeLessThanOrEqual(5000);
  });
});

describe('Vehicle', () => {
  it('скорости транспорта', () => {
    expect(VEHICLE_SPEED.scooter).toBe(2.2);
    expect(VEHICLE_SPEED.bike).toBe(2.5);
  });

  it('верхòм драться нельзя', () => {
    expect(MOUNTED_CAN_FIGHT).toBe(false);
  });

  it('isVehicleKind различает типы', () => {
    expect(isVehicleKind('scooter')).toBe(true);
    expect(isVehicleKind('car')).toBe(false);
  });
});
