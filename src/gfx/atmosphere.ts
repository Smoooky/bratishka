/**
 * Лёгкий слой Hi-Bit атмосферы новогодней Москвы поверх рендера 640×360
 * (логическая сетка 320×180 через `setTransform(RENDER_SCALE)`).
 *
 * Всё считается детерминированно от мирового X улицы (`hash`), штампы света и
 * градиенты закэшированы в `OffscreenCanvas` — в кадре нет тяжёлых аллокаций.
 * Тоновое слияние идёт на физическом буфере в 'lighter' с низкой альфой (0.12–0.22).
 */

import { BUFFER_H, BUFFER_W, VIEW_H, VIEW_W } from '../core/Camera';
import { actPalette, isStreetAct, PARK_Y, ROAD_Y } from './palette';

/** Холодные акты: идёт снег — у персонажей пар изо рта. */
export function isFrostyAct(act: number): boolean {
  return act === 0 || act === 1 || act === 3 || act === 4 || act === 5;
}

/** Интенсивность неона вывесок/гирлянд: растёт к центру (акты III–VI). */
export function neonIntensity(act: number): number {
  if (act >= 3) return 1;
  if (act <= 1) return 0.55;
  return 0.35; // метро — только лампы
}

/** Отражения на асфальте/воде: улицы и набережная (акт V). */
export function hasReflections(act: number): boolean {
  return isStreetAct(act) || act === 5;
}

/** Детерминированный псевдослучайный 0..1 (как hash в render.ts). */
function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Округление до физического пикселя (RENDER_SCALE = 2) — без субпиксельного мыла. */
function px(v: number): number {
  return Math.round(v * 2) / 2;
}

/** Полупрозрачный вариант цвета палитры (#rrggbb → rgba). */
export function withAlpha(hex: string, alpha: number): string {
  const v = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${Math.round(alpha * 1000) / 1000})`;
}

// ---- Кэш штампов света ----

const stamps = new Map<string, CanvasImageSource>();

/** OffscreenCanvas, если он есть; в node/без DOM — null (рисуем без кэша). */
function makeCanvas(w: number, h: number): OffscreenCanvas | null {
  try {
    if (typeof OffscreenCanvas === 'undefined') return null;
    return new OffscreenCanvas(w, h);
  } catch {
    return null;
  }
}

/** Круглый штамп: мягкий ореол в физических пикселях (радиус × RENDER_SCALE). */
function glowStamp(color: string): CanvasImageSource | null {
  const key = `glow:${color}`;
  const hit = stamps.get(key);
  if (hit) return hit;
  const R = 64; // физические пиксели
  const c = makeCanvas(R * 2, R * 2);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(R, R, 0, R, R, R);
  grad.addColorStop(0, withAlpha(color, 0.95));
  grad.addColorStop(0.35, withAlpha(color, 0.42));
  grad.addColorStop(0.75, withAlpha(color, 0.08));
  grad.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, R * 2, R * 2);
  stamps.set(key, c);
  return c;
}

/** Вертикальный рефлекс: столб света на дороге, тает вниз. */
function reflStamp(color: string): CanvasImageSource | null {
  const key = `refl:${color}`;
  const hit = stamps.get(key);
  if (hit) return hit;
  const W = 16;
  const H = 64;
  const c = makeCanvas(W, H);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  const v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, withAlpha(color, 0.9));
  v.addColorStop(0.55, withAlpha(color, 0.3));
  v.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-in';
  const hz = g.createLinearGradient(0, 0, W, 0);
  hz.addColorStop(0, 'rgba(0,0,0,0)');
  hz.addColorStop(0.5, 'rgba(0,0,0,1)');
  hz.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hz;
  g.fillRect(0, 0, W, H);
  stamps.set(key, c);
  return c;
}

const VIGNETTE_KEY = 'vignette';

/** Мягкая виньетка на физическом буфере 640×360 (рисуется в логических единицах). */
function vignetteStamp(): CanvasImageSource | null {
  const hit = stamps.get(VIGNETTE_KEY);
  if (hit) return hit;
  const c = makeCanvas(BUFFER_W, BUFFER_H);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(
    BUFFER_W / 2, BUFFER_H / 2, BUFFER_H * 0.32,
    BUFFER_W / 2, BUFFER_H / 2, BUFFER_H * 0.78,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.7, 'rgba(0,0,0,0.10)');
  grad.addColorStop(1, 'rgba(0,0,0,0.30)');
  g.fillStyle = grad;
  g.fillRect(0, 0, BUFFER_W, BUFFER_H);
  stamps.set(VIGNETTE_KEY, c);
  return c;
}

const BREATH_STAMPS: Record<'warm' | 'cold', CanvasImageSource | null> = { warm: null, cold: null };

/** Облачко дыхания: 2–3 мягких клуба, растущих вверх-вправо. */
function breathStamp(kind: 'warm' | 'cold'): CanvasImageSource | null {
  const cached = BREATH_STAMPS[kind];
  if (cached) return cached;
  const W = 16;
  const H = 12;
  const c = makeCanvas(W, H);
  if (!c) return null;
  const g = c.getContext('2d');
  if (!g) return null;
  const col = kind === 'warm' ? '#f2f6fa' : '#cdd9e8';
  const puffs: [number, number, number][] = [[3, 8, 2.6], [7, 5.5, 3.2], [11, 3.5, 2.2]];
  for (const [px, py, r] of puffs) {
    const grad = g.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, withAlpha(col, 0.5));
    grad.addColorStop(1, withAlpha(col, 0));
    g.fillStyle = grad;
    g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  BREATH_STAMPS[kind] = c;
  return c;
}

/** Сброс кэша штампов (тесты/смена темы). */
export function resetAtmosphereCache(): void {
  stamps.clear();
  BREATH_STAMPS.warm = null;
  BREATH_STAMPS.cold = null;
}

// ---- Источники света (мировые координаты) ----

export interface LightSpot {
  /** Мировой X источника. */
  x: number;
  y: number;
  /** Радиус пятна в логических пикселях. */
  r: number;
  color: string;
  /** 0..1 — сила свечения. */
  power: number;
}

/** Бегущая лампочка гирлянды по мировому X (не мерцает при скролле). */
function twinkle(wx: number, t: number): number {
  return 0.75 + 0.25 * Math.sin(t * 1.7 + wx * 0.07);
}

/**
 * Тёплый свет фонарей/подъездов: привязан к мировому X (фонари render.ts —
 * каждые 260 px от 140) плюс светящиеся окна по детерминированному хэшу.
 */
export function warmLights(camX: number, act: number, length: number, t: number): LightSpot[] {
  const pal = actPalette(act);
  const out: LightSpot[] = [];
  const street = isStreetAct(act);
  const butovo = act === 0 || act === 1; // Бутово: фонари уже нарисованы в PNG-панораме
  const lampY = street ? 108 : 80;
  for (let wx = 140; wx < length && !butovo; wx += 260) {
    const sx = wx - camX;
    if (sx < -48 || sx > VIEW_W + 48) continue;
    out.push({ x: wx + 7, y: lampY, r: 30, color: pal.warm, power: 1 });
  }
  // редкие «горящие окна»/подъезды по мировым слотам
  const SLOT = 72;
  for (let wx = Math.floor((camX - 40) / SLOT) * SLOT; wx < camX + VIEW_W + 40; wx += SLOT) {
    const i = Math.floor(wx / SLOT);
    const r = hash(i * 41 + act * 17);
    if (r >= 0.45) continue;
    out.push({
      x: wx + Math.floor(hash(i * 9) * 30),
      y: 44 + Math.floor(hash(i * 3 + 2) * 40),
      r: 12 + Math.floor(hash(i * 5) * 8),
      color: pal.warm,
      power: 0.5 + r * 0.6,
    });
  }
  // тёплое дыхание гирлянд — совсем лёгкая пульсация
  for (const s of out) s.power *= 0.92 + 0.08 * Math.sin(t * 0.8 + s.x * 0.02);
  return out;
}

/** Неон вывесок/гирлянд: плотность и яркость растут к центру (III–VI). */
export function neonLights(camX: number, act: number, t: number): LightSpot[] {
  const pal = actPalette(act);
  const k = neonIntensity(act);
  if (k <= 0) return [];
  const out: LightSpot[] = [];
  const SLOT = act === 6 ? 56 : 84;
  for (let wx = Math.floor((camX - 40) / SLOT) * SLOT; wx < camX + VIEW_W + 40; wx += SLOT) {
    const i = Math.floor(wx / SLOT);
    if (hash(i * 29 + act * 7 + 1) > 0.35 + 0.5 * k) continue;
    out.push({
      x: wx + Math.floor(hash(i * 11) * 40),
      y: 52 + Math.floor(hash(i * 13 + 5) * 36),
      r: 10 + Math.floor(hash(i * 17) * 10),
      color: hash(i * 23) < 0.18 ? pal.warm : pal.neon,
      power: k * twinkle(wx, t),
    });
  }
  return out;
}

// ---- Отрисовка ----

function drawGlows(ctx: CanvasRenderingContext2D, camX: number, act: number, length: number, t: number): void {
  const spots = [...warmLights(camX, act, length, t), ...neonLights(camX, act, t)];
  if (spots.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of spots) {
    const sx = s.x - camX;
    if (sx < -s.r || sx > VIEW_W + s.r) continue;
    const stamp = glowStamp(s.color);
    ctx.globalAlpha = Math.max(0.05, Math.min(0.22, 0.18 * s.power));
    if (stamp) {
      ctx.drawImage(stamp, sx - s.r, s.y - s.r, s.r * 2, s.r * 2);
    } else {
      ctx.fillStyle = withAlpha(s.color, 0.5);
      ctx.fillRect(sx - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
  }
  ctx.restore();
}

function drawReflections(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  const pal = actPalette(act);
  const top = act === 5 ? PARK_Y : ROAD_Y + 1;
  const refl = reflStamp(pal.neon);
  const warmRefl = reflStamp(pal.warm);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const SLOT = act === 5 ? 88 : 64;
  for (let wx = Math.floor((camX - 40) / SLOT) * SLOT; wx < camX + VIEW_W + 40; wx += SLOT) {
    const i = Math.floor(wx / SLOT);
    const r = hash(i * 37 + act * 11);
    if (r > (act === 5 ? 0.8 : 0.55)) continue;
    const sx = px(wx - camX + Math.floor(hash(i * 7) * 20));
    const w = 4 + Math.floor(hash(i * 19) * 5);
    const h = (act === 5 ? 18 : 10) + Math.floor(hash(i * 3) * 8);
    const stamp = r < 0.3 ? warmRefl : refl;
    ctx.globalAlpha = Math.max(0.08, Math.min(0.14, 0.1 + r * 0.06));
    if (stamp) ctx.drawImage(stamp, sx - w / 2, top + 1, w, h);
    else {
      ctx.fillStyle = withAlpha(r < 0.3 ? pal.warm : pal.neon, 0.5);
      ctx.fillRect(sx - w / 2, top + 1, w, h);
    }
  }
  ctx.restore();
}

export interface BreathActor {
  /** Мировой X персонажа (центр). */
  x: number;
  /** Y ступней на земле (plane ходьбы), не голова. */
  y: number;
  facing: number;
  /** Стабильный сид — свой ритм дыхания. */
  seed: number;
  /** Множитель роста rig (у крупных боссов > 1). */
  scale?: number;
  /** Персонаж лежит/мёртв — пар не идёт. */
  prone?: boolean;
}

/** Высота рта над ступнями в логических px: голова рига начинается на −25, центр лица — −22.5. */
const MOUTH_Y = 22.5;
/** Смещение рта по взгляду: сдвиг головы против подъёма руг (idle lean 0). */
const MOUTH_X = 4.5;

const BREATH_PERIOD = 2.6;

/** Пар изо рта: детерминированные клубы, фаза от времени и сида (>0 лишь подышать). */
export function breathPhase(seed: number, t: number): { active: boolean; u: number } {
  const period = BREATH_PERIOD + hash(seed * 5) * 0.9;
  const local = (t + hash(seed * 13) * period) % period;
  return { active: local < 1.1, u: local / 1.1 };
}

/** Точка рта в мире: ступни + рост рига (scale), сдвиг вперёд по взгляду. */
export function breathMouth(actor: BreathActor): { x: number; y: number } {
  const sc = actor.scale ?? 1;
  return {
    x: actor.x + Math.sign(actor.facing || 1) * MOUTH_X * sc,
    y: actor.y - MOUTH_Y * sc,
  };
}

/** Пар изо рта у живых персонажей (улица/набережная). Вызывать в мировом пространстве. */
export function drawBreath(ctx: CanvasRenderingContext2D, act: number, actors: readonly BreathActor[], t: number): void {
  if (!isFrostyAct(act)) return;
  const stamp = breathStamp('cold');
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (const a of actors) {
    if (a.prone) continue; // лежачие/мёртвые не дышат
    const ph = breathPhase(a.seed, t);
    if (!ph.active) continue;
    const mouth = breathMouth(a);
    const sc = a.scale ?? 1;
    const sx = px(mouth.x);
    const sy = px(mouth.y - ph.u * 6 * sc); // пар поднимается вверх
    if (sx < -16 || sx > VIEW_W + 16) continue;
    const w = (6 + ph.u * 6) * sc;
    const h = (4 + ph.u * 5) * sc;
    ctx.globalAlpha = Math.max(0, 0.34 * (1 - ph.u));
    if (stamp) ctx.drawImage(stamp, sx - (a.facing < 0 ? w : 0), sy - h / 2, w, h);
    else ctx.fillRect(sx, sy, w, 2);
  }
  ctx.restore();
}

/**
 * Общий проход между миром и HUD: ореолы + отражения + виньетка.
 * Вызывать после отрисовки мира (тряска уже снята), но ДО HUD.
 */
export function renderAtmosphere(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  length: number,
  t: number,
): void {
  const prev = ctx.globalCompositeOperation;
  drawGlows(ctx, camX, act, length, t);
  if (hasReflections(act)) drawReflections(ctx, camX, act);
  ctx.globalCompositeOperation = prev;
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
}

/**
 * Пост-эффект ПОСЛЕ HUD (виньетка краёв). HUD рисуется поверх мира и тени дома,
 * поэтому затемнение идёт последним тонким слоем и не съедает текст «ДОЛГ: …».
 */
export function renderPostHudAtmosphere(ctx: CanvasRenderingContext2D): void {
  drawVignette(ctx);
}

/** Мягкая виньетка краёв экрана (логическая сетка 320×180). */
export function drawVignette(ctx: CanvasRenderingContext2D): void {
  const stamp = vignetteStamp();
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (stamp) ctx.drawImage(stamp, 0, 0, VIEW_W, VIEW_H);
  else {
    // fallback без OffscreenCanvas: тонкая рамка
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, VIEW_W, 3);
    ctx.fillRect(0, VIEW_H - 3, VIEW_W, 3);
    ctx.fillRect(0, 0, 3, VIEW_H);
    ctx.fillRect(VIEW_W - 3, 0, 3, VIEW_H);
  }
  ctx.restore();
}
