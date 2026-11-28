/** Транспорт курьера (docs/02 §7, docs/07 §7). */

export type VehicleKind = 'scooter' | 'bike';

export const VEHICLE_SPEED: Record<VehicleKind, number> = {
  scooter: 2.2,
  bike: 2.5,
};

export const SIDEWALK_FINE = 500;
export const PARKING_FINE = 300;
/** Верхом драться нельзя. */
export const MOUNTED_CAN_FIGHT = false;

export function isVehicleKind(v: unknown): v is VehicleKind {
  return v === 'scooter' || v === 'bike';
}
