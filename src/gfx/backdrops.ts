/**
 * Лёгкий кеширующий загрузчик PNG-панорам фона (`public/assets/bg/<id>.png`).
 *
 * Как и атласы персонажей (`atlas.ts`), пока изображение не загружено или в
 * среде без `Image` (Vitest/Node), `drawBackdrop` мгновенно возвращает `false`,
 * и рендер спокойно продолжает процедурный фон.
 */

interface LoadedBackdrop {
  image: HTMLImageElement;
  width: number;
  height: number;
}

const backdrops = new Map<string, LoadedBackdrop>();
const pending = new Set<string>();

/** Явный URL конкретного фона (по умолчанию `/assets/bg/${id}.png`; `prop_*`/`building_*`/`car_*` — `/assets/props/`). */
const URLS: Record<string, string> = {
  act1_skyline: '/assets/bg/act1_skyline.png',
  act1_midground: '/assets/bg/act1_midground.png',
  car_0: '/assets/props/car_0.png',
  car_1: '/assets/props/car_1.png',
  car_2: '/assets/props/car_2.png',
  car_3: '/assets/props/car_3.png',
};

function urlFor(id: string): string {
  if (URLS[id]) return URLS[id];
  if (id.startsWith('prop_') || id.startsWith('building_') || id.startsWith('car_')) return `/assets/props/${id}.png`;
  return `/assets/bg/${id}.png`;
}

/** Уже загружен ли фон. */
export function hasBackdrop(id: string): boolean {
  return backdrops.has(id);
}

/** Загруженный фон (для реальных размеров PNG-пропсов) или `undefined`, пока грузится. */
export function getBackdrop(id: string): { image: HTMLImageElement; width: number; height: number } | undefined {
  return backdrops.get(id);
}

/** Поставить фон в очередь загрузки (повторные вызовы безопасны). */
export function preloadBackdrop(id: string): void {
  if (backdrops.has(id) || pending.has(id)) return;
  if (typeof Image === 'undefined') return;
  pending.add(id);
  const image = new Image();
  image.decoding = 'async';
  image.onload = () => {
    pending.delete(id);
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      backdrops.set(id, { image, width: image.naturalWidth, height: image.naturalHeight });
    }
  };
  image.onerror = () => pending.delete(id);
  image.src = urlFor(id);
}

/**
 * Нарисовать PNG-пропс одним экземпляром с опорой на нижний край.
 * Возвращает `false`, если картинка ещё не готова — рисуй процедурный fallback.
 */
export function drawProp(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  bottomY: number,
  scale = 0.5,
  opts: { alpha?: number; filter?: string } = {},
): boolean {
  const bg = backdrops.get(id);
  if (!bg) {
    preloadBackdrop(id);
    return false;
  }
  const w = Math.max(1, Math.round(bg.width * scale));
  const h = Math.max(1, Math.round(bg.height * scale));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts.filter) ctx.filter = opts.filter;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.drawImage(bg.image, Math.round(x), Math.round(bottomY) - h, w, h);
  ctx.restore();
  return true;
}

export interface BackdropOpts {
  /** Камера мира (логические px). */
  camX: number;
  /** Параллакс от `camX`. */
  factor: number;
  /** Линия нижнего края полоски в логических координатах. */
  bottomY: number;
  /** Масштаб текстуры (по умолчанию 0.5). */
  scale?: number;
  /** CSS-фильтр при отрисовке (например, `brightness(0.6) saturate(0.85)`). */
  filter?: string;
}

/**
 * Бесшовно замостить фон по горизонтали с параллаксом.
 * Возвращает `false`, если фон ещё не готов — рисуй процедурный слой.
 */
export function drawBackdrop(ctx: CanvasRenderingContext2D, id: string, opts: BackdropOpts): boolean {
  const bg = backdrops.get(id);
  if (!bg) return false;
  const scale = opts.scale ?? 0.5;
  const tileW = Math.max(1, Math.round(bg.width * scale));
  const tileH = Math.max(1, Math.round(bg.height * scale));
  const top = Math.round(opts.bottomY) - tileH;
  // целочисленный сдвиг — без 1px-мерцания пиксельной панорамы
  const off = Math.floor(opts.camX * opts.factor);
  const x0 = ((off % tileW) + tileW) % tileW;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts.filter) ctx.filter = opts.filter;
  for (let x = -x0; x < 320; x += tileW) ctx.drawImage(bg.image, x, top, tileW, tileH);
  ctx.restore(); // вместе с фильтром: ctx.filter сбрасывается
  return true;
}
