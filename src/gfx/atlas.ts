/**
 * Гибридный загрузчик PNG-атласов персонажей.
 *
 * Атлас — PNG-лист: кадры идут сеткой, анимации занимают строки.
 * Файлы лежат в `public/assets/sprites/<id>.png` (URL по умолчанию
 * `/assets/sprites/<id>.png`). Пока лист не загружен, `drawSprite` мгновенно
 * возвращает `false` — рендер продолжает процедурный `drawRig`.
 *
 * Чистый Canvas 2D / OffscreenCanvas, без внешних зависимостей.
 */

export interface AnimDef {
  /** Строка атласа (0 — верхняя). */
  row: number;
  /** Количество кадров в строке. */
  frames: number;
  /** Скорость проигрывания, кадров в секунду. */
  fps: number;
  /** Зациклена ли анимация (по умолчанию `true`). */
  loop?: boolean;
}

export interface SpriteSheetSpec {
  /** Идентификатор листа, он же имя файла `<id>.png`. */
  id: string;
  /** Явный URL (по умолчанию `/assets/sprites/${id}.png`). */
  url?: string;
  frameW: number;
  frameH: number;
  /** Смещение «ступней» персонажа внутри кадра от левого верхнего угла. */
  anchorX: number;
  anchorY: number;
  anims: Record<string, AnimDef>;
}

export interface DrawSpriteOpts {
  sheetId: string;
  /** Имя анимации из `SpriteSheetSpec.anims`. */
  anim: string;
  x: number;
  y: number;
  /** Время анимации в секундах (для расчёта кадра). */
  time?: number;
  /** Явный индекс кадра — перекрывает расчёт по времени. */
  frame?: number;
  /** Направление: -1 зеркалит по горизонтали, иначе 1. */
  facing?: number;
  /** Дополнительное зеркало по X (независимо от `facing`). */
  flipX?: boolean;
  scale?: number;
  /** Ключ кэша перекраски (например, вариант гражданского). */
  variantKey?: string;
  /** Карта перекраски палитры: `#rrggbb` → `#rrggbb`. */
  colorMap?: Record<string, string>;
  /** Цвет сплошного силуэта (hit-flash). */
  tint?: string;
}

interface LoadedSheet {
  spec: SpriteSheetSpec;
  image: HTMLImageElement;
}

const sheets = new Map<string, LoadedSheet>();
const variants = new Map<string, OffscreenCanvas>();
/** Один переиспользуемый буфер для tint-силуэта. */
let tintScratch: OffscreenCanvas | null = null;

/** Загружен ли лист в реестр. */
export function hasSheet(id: string): boolean {
  return sheets.has(id);
}

/** Загрузить PNG-лист и зарегистрировать его. Возвращает `false` при ошибке/отсутствии DOM. */
export async function loadSheet(spec: SpriteSheetSpec): Promise<boolean> {
  if (sheets.has(spec.id)) return true;
  if (typeof Image === 'undefined') return false;
  const url = spec.url ?? `/assets/sprites/${spec.id}.png`;
  const image = new Image();
  image.decoding = 'async';
  const loaded = await new Promise<boolean>((resolve) => {
    image.onload = () => resolve(image.naturalWidth > 0 && image.naturalHeight > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });
  if (!loaded) return false;
  sheets.set(spec.id, { spec, image });
  return true;
}

/** Чистый расчёт кадра: секунды → индекс кадра с учётом `loop`. */
export function computeAnimFrame(anim: AnimDef, time: number): number {
  const frames = Math.max(1, Math.floor(anim.frames));
  if (frames === 1) return 0;
  const fps = anim.fps > 0 ? anim.fps : 1;
  const tick = Math.floor((time > 0 ? time : 0) * fps);
  if (anim.loop === false) return Math.min(frames - 1, tick);
  return ((tick % frames) + frames) % frames;
}

/** `#rgb`/`#rrggbb` → [r, g, b] или `null`. */
function parseColor(color: string): [number, number, number] | null {
  const hex = color.trim().replace(/^#/, '');
  if (hex.length === 3) {
    const r = hex[0];
    const g = hex[1];
    const b = hex[2];
    return [parseInt(r + r, 16), parseInt(g + g, 16), parseInt(b + b, 16)];
  }
  if (hex.length !== 6) return null;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return [r, g, b];
}

/** Перекрашенная копия всего листа (кэш по листу + variantKey + карте цветов). */
function getVariant(sheet: LoadedSheet, colorMap: Record<string, string>, variantKey?: string): CanvasImageSource {
  if (typeof OffscreenCanvas === 'undefined') return sheet.image;
  const entries = Object.entries(colorMap);
  if (entries.length === 0) return sheet.image;

  const mapKey = entries
    .map(([from, to]) => `${from.toLowerCase()}:${to.toLowerCase()}`)
    .sort()
    .join(',');
  const key = `${sheet.spec.id}|${variantKey ?? ''}|${mapKey}`;
  const cached = variants.get(key);
  if (cached) return cached;

  const image = sheet.image;
  const w = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const canvas = new OffscreenCanvas(w, h);
  const c = canvas.getContext('2d');
  if (!c) return image;
  c.imageSmoothingEnabled = false;
  c.drawImage(image, 0, 0);

  const data = c.getImageData(0, 0, w, h);
  const map = new Map<number, [number, number, number]>();
  for (const [from, to] of entries) {
    const a = parseColor(from);
    const b = parseColor(to);
    if (a && b) map.set((a[0] << 16) | (a[1] << 8) | a[2], b);
  }
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const target = map.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    if (target) {
      px[i] = target[0];
      px[i + 1] = target[1];
      px[i + 2] = target[2];
    }
  }
  c.putImageData(data, 0, 0);
  variants.set(key, canvas);
  return canvas;
}

/** Белый (или заданного цвета) силуэт кадра на едином OffscreenCanvas. */
function renderTint(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  fw: number,
  fh: number,
  color: string,
): OffscreenCanvas | null {
  if (typeof OffscreenCanvas === 'undefined') return null;
  if (!tintScratch || tintScratch.width < fw || tintScratch.height < fh) {
    tintScratch = new OffscreenCanvas(fw, fh);
  }
  const c = tintScratch.getContext('2d');
  if (!c) return null;
  c.clearRect(0, 0, tintScratch.width, tintScratch.height);
  c.globalCompositeOperation = 'source-over';
  c.imageSmoothingEnabled = false;
  c.drawImage(source, sx, sy, fw, fh, 0, 0, fw, fh);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, fw, fh);
  c.globalCompositeOperation = 'source-over';
  return tintScratch;
}

/**
 * Нарисовать кадр атласа. `false` — листа/анимации нет, вызывающий рисует Rig.
 * Anchor — точка ступней, поэтому x/y совпадают с контрактом `drawRig`.
 */
export function drawSprite(ctx: CanvasRenderingContext2D, opts: DrawSpriteOpts): boolean {
  const sheet = sheets.get(opts.sheetId);
  if (!sheet) return false;
  const anim = sheet.spec.anims[opts.anim];
  if (!anim) return false;

  const { frameW, frameH, anchorX, anchorY } = sheet.spec;
  const frames = Math.max(1, Math.floor(anim.frames));
  const rawFrame = opts.frame !== undefined ? Math.floor(opts.frame) : computeAnimFrame(anim, opts.time ?? 0);
  const frame = Math.min(frames - 1, Math.max(0, rawFrame));
  const sx = frame * frameW;
  const sy = anim.row * frameH;

  let source: CanvasImageSource = sheet.image;
  if (opts.colorMap) source = getVariant(sheet, opts.colorMap, opts.variantKey);

  const scale = opts.scale ?? 1;
  const sign = (opts.facing ?? 1) < 0 ? -1 : 1;
  const flip = opts.flipX ? -1 : 1;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // Координаты не округляем: при scale 0.5 (Hi-Bit 2×) дробный сдвиг обязан
  // остаться дробным, иначе ступни уедут относительно `drawRig`.
  ctx.translate(opts.x, opts.y);
  ctx.scale(sign * flip * scale, scale);

  if (opts.tint) {
    const tinted = renderTint(source, sx, sy, frameW, frameH, opts.tint);
    if (tinted) {
      ctx.drawImage(tinted, 0, 0, frameW, frameH, -anchorX, -anchorY, frameW, frameH);
      ctx.restore();
      return true;
    }
  }
  ctx.drawImage(source, sx, sy, frameW, frameH, -anchorX, -anchorY, frameW, frameH);
  ctx.restore();
  return true;
}
