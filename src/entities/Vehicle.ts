/** Транспорт курьера (docs/02 §7, docs/07 §7). */

export type VehicleKind = 'scooter' | 'bike';

export const VEHICLE_SPEED: Record<VehicleKind, number> = {
  scooter: 2.2,
  bike: 2.5,
};

// Штрафы за парковку/тротуар вырезаны (дизайн-ревью §16, docs/07 §7.2):
// транспорт — только экономия времени; розыск/карма — только за сбитого прохожего.

/** Верхом драться нельзя. */
export const MOUNTED_CAN_FIGHT = false;

export function isVehicleKind(v: unknown): v is VehicleKind {
  return v === 'scooter' || v === 'bike';
}
