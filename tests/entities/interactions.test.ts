import { describe, expect, it } from 'vitest';
import { resolveBump } from '../../src/entities/interactions';
import { MOUNTED_CAN_FIGHT, VEHICLE_SPEED, isVehicleKind } from '../../src/entities/Vehicle';

describe('resolveBump', () => {
  it('извиниться — нейтрально, без реакции', () => {
    const out = resolveBump('apologize');
    expect(out.karma).toBe(0);
    expect(out.heat).toBe(0);
    expect(out.response).toBeNull();
  });

  it('сражаться — -10 кармы, +1 розыск, случайная реакция', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) seen.add(resolveBump('fight').response!);
    expect(seen.has('fight')).toBe(true);
    expect(seen.has('flee')).toBe(true);
    const out = resolveBump('fight');
    expect(out.karma).toBe(-10);
    expect(out.heat).toBe(1);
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
