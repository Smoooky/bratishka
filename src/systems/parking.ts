/**
 * Детерминированная раскладка припаркованных машин в парковочном ряду.
 * Одна и та же функция `carFor(act, bay)` используется и рендером, и коллизиями —
 * поэтому машины стабильны между кадрами, а препятствия совпадают с картинкой.
 */

/** Шаг парковочного места в мировых пикселях. */
export const BAY_W = 40;
/** Отступ кузова от левой границы места. */
const PAD = 4;

/** Типы кузова: 0 седан, 1 хэтчбек, 2 фургон/буханка, 3 такси, 4 джип. */
const WIDTHS = [26, 24, 32, 26, 28];
const COLORS = ['#3a2a2a', '#2a3a4a', '#4a5a3a', '#5a5a2a', '#2a4a4a', '#4a3a2a'];

export interface ParkedCar {
  bay: number;
  /** Мировой x левого края кузова. */
  x: number;
  w: number;
  kind: number;
  color: string;
}

function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Машина в месте `bay` (или null — пустое место). ~45% мест пустые. */
export function carFor(act: number, bay: number): ParkedCar | null {
  if (bay < 0) return null;
  if (hash(bay * 53 + act * 17) < 0.45) return null;
  const kind = Math.floor(hash(bay * 71 + act * 29) * WIDTHS.length);
  return {
    bay,
    x: bay * BAY_W + PAD,
    w: WIDTHS[kind],
    kind,
    color: COLORS[Math.floor(hash(bay * 13 + act * 7) * COLORS.length)],
  };
}

/** Машина, перекрывающая мировую координату x в этом акте (или null). */
export function parkedCarAt(act: number, worldX: number): ParkedCar | null {
  const bay = Math.floor(worldX / BAY_W);
  for (const b of [bay - 1, bay, bay + 1]) {
    const c = carFor(act, b);
    if (c && worldX >= c.x && worldX <= c.x + c.w) return c;
  }
  return null;
}
