/**
 * Giga-Courier: собирает ВСЕ 16 строк `public/assets/sprites/courier.png`
 * (256×1536, кадр 64×96, ступни в (col*64+32, row*96+88)) из ОДНОГО
 * очищенного кадра `tmp/giga-courier.jpeg`.
 *
 * Принцип: берём чистый хромакей + nearest-neighbor без мыла из
 * `scripts/import-ai-frame.ts`, получаем единый базовый спрайт роста 46 px,
 * а все позы делаем cutout-деформацией этого же спрайта по зонам:
 *   • верх (0..65% высоты)  — монолитный (голова + торс + короб);
 *   • низ  (65..100%)       — ноги, разделённые по X на заднюю левую и
 *                             переднюю правую относительно центра между штанинами.
 * Стиль и одежда никогда не меняются — меняются только сдвиги зон.
 *
 * Запуск: npx tsx scripts/rig-giga-courier.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { poseFrame, type PoseName } from '../src/gfx/sprites/rig';

// ─── Геометрия листа (синхронно с src/gfx/sprites/sheets.ts) ────────────────
const CELL_W = 64;
const CELL_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const ATLAS_W = 256;
const ATLAS_H = 1536;
const ROWS = 16;

const BASE_H = 46; // рост персонажа в px кадра = 23 px мира при scale 0.5
const UPPER = 0.65; // стык «верх / ноги»
const HEM = '#1e2026'; // цвет штанов для заливки стыков бедер
const INK = '#080b12'; // обводка конечностей
const PANTS = '#1a2133';
const SLEEVE = '#1b2740';
const SLEEVE_HI = '#2d3e63';
const CUFF = '#dfe6e9';
const SKIN = '#c8a06a';
const SHOE = '#232c40';
const SOLE = '#c9d3dd';

const POSE_ROWS: readonly PoseName[] = [
  'idle',
  'walk',
  'talk',
  'jab',
  'straight',
  'lowkick',
  'swing',
  'jump',
  'jumpkick',
  'hurt',
  'dodge',
  'dead',
  'telegraph',
  'attack',
  'hitstun',
  'knockdown',
];

/** Боевые позы: не зациклены — берём самый выразительный кадр. */
const FIXED_PHASE: Partial<Record<PoseName, number>> = {
  idle: 0,
  talk: 0.5,
  jab: 0.3,
  straight: 0.3,
  lowkick: 0.2,
  swing: 0.3,
  jump: 0,
  jumpkick: 0,
  hurt: 0,
  dodge: 0,
  dead: 0,
  telegraph: 0,
  attack: 0.3,
  hitstun: 0,
  knockdown: 0,
};

// ─── Пиксельный буфер кадра ─────────────────────────────────────────────────

type RGBA = readonly [number, number, number, number];
type Px = RGBA | null;

/** Полукадровый буфер с коррекцией общего сдвига частей по `poseFrame`. */
class Frame {
  readonly w = CELL_W;
  readonly h = CELL_H;
  readonly buf: Px[];
  constructor() {
    this.buf = new Array<Px>(CELL_W * CELL_H).fill(null);
  }
  pix(x: number, y: number): Px {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.buf[y * this.w + x] ?? null;
  }
  set(x: number, y: number, p: Px): void {
    if (!p || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.buf[y * this.w + x] = p;
  }
  /** Заливка пикселя, если он пуст. */
  fill(x: number, y: number, p: RGBA): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (this.buf[i] === null) this.buf[i] = p;
  }
}

function rgb(hex: string): RGBA {
  const v = hex.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), 255];
}

const HEM_PX = rgb(HEM);
const INK_PX = rgb(INK);
const PANTS_PX = rgb(PANTS);
const SLEEVE_PX = rgb(SLEEVE);
const SLEEVE_HI_PX = rgb(SLEEVE_HI);
const CUFF_PX = rgb(CUFF);
const SKIN_PX = rgb(SKIN);
const SHOE_PX = rgb(SHOE);
const SOLE_PX = rgb(SOLE);

// ─── 1. Исходник: хромакей + nearest-neighbor (как в import-ai-frame.ts) ────

function loadBase(): { pix: Px[]; w: number; h: number } {
  const srcPath = 'tmp/giga-courier.jpeg';
  if (!existsSync(srcPath)) throw new Error(`Нет исходника ${srcPath}`);
  const { width: sw, height: sh, data: sd } = jpeg.decode(readFileSync(srcPath), { useTArray: true });
  const mask = new Uint8Array(sw * sh);
  let minX = sw, minY = sh, maxX = 0, maxY = 0;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const r = sd[i]!, g = sd[i + 1]!, b = sd[i + 2]!;
      const isGreen = g > 110 && g > r * 1.35 && g > b * 1.35;
      if (isGreen) continue;
      mask[y * sw + x] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const targetW = Math.max(1, Math.round((bw / bh) * BASE_H));

  const pix = new Array<Px>(targetW * BASE_H).fill(null);
  for (let dy = 0; dy < BASE_H; dy++) {
    const sy = Math.min(maxY, minY + Math.floor(((dy + 0.5) / BASE_H) * bh));
    for (let dx = 0; dx < targetW; dx++) {
      const sx = Math.min(maxX, minX + Math.floor(((dx + 0.5) / targetW) * bw));
      if (!mask[sy * sw + sx]) continue;
      const si = (sy * sw + sx) * 4;
      const r = sd[si]!, b = sd[si + 2]!;
      let g = sd[si + 1]!;
      if (g > r && g > b) g = Math.round((r + b) / 2); // снять зелёный отлив JPEG
      pix[dy * targetW + dx] = [r, g, b, 255];
    }
  }
  return { pix, w: targetW, h: BASE_H };
}

const BASE = loadBase();
/** Левый край базового спрайта в координатах кадра (как в import-ai-frame: +2 за короб). */
const BASE_X0 = Math.round(ANCHOR_X - BASE.w / 2) + 2;
const BASE_Y0 = ANCHOR_Y - BASE_H;
/** Центр между штанинами (по X кадра) — разделитель задней/передней ноги. */
function splitX(): number {
  let sum = 0;
  let n = 0;
  const y0 = Math.floor(BASE_H * UPPER);
  for (let dy = y0; dy < BASE_H; dy++) {
    for (let dx = 0; dx < BASE.w; dx++) {
      if (!BASE.pix[dy * BASE.w + dx]) continue;
      sum += dx;
      n++;
    }
  }
  return BASE_X0 + (n > 0 ? sum / n : BASE.w / 2);
}
const SPLIT_X = splitX();
const LEG_TOP = BASE_Y0 + Math.floor(BASE_H * UPPER); // Y стыка верх/ноги

/** Базовый пиксель спрайта по координатам кадра (или null). */
/// Базовый пиксель по координатам кадра (утилита для ручной отладки).
export function basePix(x: number, y: number): Px {
  const dx = x - BASE_X0;
  const dy = y - BASE_Y0;
  if (dx < 0 || dy < 0 || dx >= BASE.w || dy >= BASE_H) return null;
  return BASE.pix[dy * BASE.w + dx] ?? null;
}

// ─── 2. Композит: монолитный верх + ноги по зонам + заливка стыка ───────────

interface LegSpec {
  /** Сдвиг ноги по X. */
  dx: number;
  /** Подъём от пола (px, положительное — вверх). */
  lift: number;
}

interface Compose {
  /** Общий сдвиг верха (голова+торс+короб) — монолитом. */
  upper: { dx: number; dy: number };
  /** Задняя (левая по экрану) нога. */
  back: LegSpec;
  /** Передняя (правая по экрану) нога. */
  front: LegSpec;
}

function baseCompose(): Compose {
  return { upper: { dx: 0, dy: 0 }, back: { dx: 0, lift: 0 }, front: { dx: 0, lift: 0 } };
}

/**
 * Разносит части базового спрайта по зонам. Верх рисуется монолитом,
 * ноги — двумя колонками относительно SPLIT_X; стык бедер заливаем `HEM`.
 */
function compose(parts: Compose): Frame {
  const f = new Frame();
  // Верхняя зона: сплошной сдвиг, кепка/короб/руки не разъезжаются.
  for (let y = 0; y < BASE_H; y++) {
    const upper = BASE_Y0 + y < LEG_TOP;
    for (let x = 0; x < BASE.w; x++) {
      const p = BASE.pix[y * BASE.w + x];
      if (!p) continue;
      const bx = BASE_X0 + x;
      const by = BASE_Y0 + y;
      if (upper) {
        f.set(bx + parts.upper.dx, by + parts.upper.dy, p);
        continue;
      }
      const leg = bx < SPLIT_X ? parts.back : parts.front;
      f.set(bx + leg.dx, by - leg.lift, p);
    }
  }
  // Общая высота верха (с учётом дыхания) — от неё чистим стык.
  const upperBottom = LEG_TOP - 1 + parts.upper.dy;
  // Стык бедер: заливаем штанами пустоты рядом со стыком ног.
  const seamTop = Math.max(LEG_TOP, upperBottom - 1);
  for (let y = seamTop; y <= LEG_TOP + 2; y++) {
    for (let x = Math.round(SPLIT_X) - 5; x <= Math.round(SPLIT_X) + 4; x++) {
      const near = f.pix(x - 1, y) || f.pix(x + 1, y) || f.pix(x, y - 1) || f.pix(x, y + 1);
      if (!near) continue;
      f.fill(x, y, HEM_PX);
    }
  }
  // Зазор под задней ногой (поднята) — плоскость пола не пустует у штанин.
  for (const leg of [parts.back, parts.front]) {
    if (leg.lift <= 0) continue;
    for (let y = ANCHOR_Y - leg.lift + 1; y <= ANCHOR_Y; y++) {
      for (let x = 0; x < CELL_W; x++) {
        const under = f.pix(x, ANCHOR_Y - leg.lift);
        if (!under) continue;
        f.fill(x, y, under);
        break;
      }
    }
  }
  return f;
}

/** Кадр базового спрайта в координатах кадра (нулевая поза). */
export function restFrame(): Frame {
  return compose(baseCompose());
}

// ─── 3. Дорисовка: рука, кроссовок, поджатые ноги ──────────────────────────

type Dir = 1 | -1;
const FACE: Dir = 1; // исходник смотрит вправо; facing зеркалит drawSprite

/** Крепкий выброс кулака в синем рукаве вперёд на `reach` px. */
function punch(f: Frame, shoulderX: number, shoulderY: number, reach: number, thick: number): void {
  const x0 = shoulderX + FACE * 2;
  for (let i = 0; i < reach; i++) {
    const x = x0 + FACE * i;
    for (let t = -thick / 2; t <= thick / 2; t++) {
      const y = shoulderY + Math.round(t * 0.5);
      f.set(x, y, INK_PX);
      f.set(x, y + 1, i > reach - 3 ? SKIN_PX : SLEEVE_PX);
    }
  }
  // манжета + кулак на конце
  const endX = x0 + FACE * (reach - 1);
  for (let t = -thick / 2; t <= thick / 2; t++) {
    const y = shoulderY + Math.round(t * 0.5);
    f.set(endX - FACE * 2, y + 1, CUFF_PX);
    f.set(endX, y, INK_PX);
    f.set(endX, y + 1, SKIN_PX);
    f.set(endX + FACE, y + 1, SKIN_PX);
  }
  // верхний блик рукава
  for (let i = 1; i < reach - 3; i++) f.set(x0 + FACE * i, shoulderY - thick / 2 + 1, SLEEVE_HI_PX);
}

/** Чёрно-белый кроссовок, выброшенный вперёд. */
function kickShoe(f: Frame, hipX: number, hipY: number, reach: number): void {
  const dir: Dir = FACE;
  // штанина
  for (let i = 0; i < reach; i++) {
    const x = hipX + dir * i;
    f.set(x, hipY, INK_PX);
    f.set(x, hipY + 1, PANTS_PX);
    f.set(x, hipY + 2, INK_PX);
  }
  const shoeX = hipX + dir * reach;
  for (let y = hipY - 1; y <= hipY + 4; y++) {
    for (let x = shoeX; x <= shoeX + dir * 4; x += dir) f.set(x, y, INK_PX);
  }
  for (let y = hipY; y <= hipY + 3; y++) {
    for (let x = shoeX + dir; x < shoeX + dir * 4; x += dir) f.set(x, y, SHOE_PX);
  }
  for (let x = shoeX + dir; x < shoeX + dir * 4; x += dir) f.set(x, hipY + 3, SOLE_PX);
}

/** Поджать обе ноги вверх на `amount` px (прыжок). */
function tuckLegs(f: Frame, amount: number): Frame {
  const g = new Frame();
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) {
      const p = f.pix(x, y);
      if (p) g.set(x, y < LEG_TOP ? y : y - amount, p);
    }
  }
  return g;
}

// ─── 4. Поворот на 90° для лежачих поз ─────────────────────────────────────

function rotateDown(f: Frame): Frame {
  const g = new Frame();
  let minY = CELL_H, maxY = 0;
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) {
      if (!f.pix(x, y)) continue;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxY < minY) return g;
  const cx = ANCHOR_X;
  for (let y = minY; y <= maxY; y++) {
    for (let x = 0; x < CELL_W; x++) {
      const p = f.pix(x, y);
      if (!p) continue;
      // поворот на 90°: голова уходит в +X, ступни — на уровень Y=88
      const tx = cx + (y - minY);
      const ty = ANCHOR_Y - (x - (cx - (maxY - minY) / 2));
      g.set(Math.round(tx), Math.round(ty), p);
    }
  }
  return g;
}

// ─── 5. Сборка кадра по позе и фазе ────────────────────────────────────────

function buildFrame(pose: PoseName, phase: number): Frame {
  const fr = poseFrame(pose, phase);
  // Корпус/голова/руки — монолитный сдвиг; ноги — из poseFrame.
  const upperDx = Math.round(fr.lean);
  const upperDy = Math.round(fr.head.dy + fr.torso.dy);
  const parts = baseCompose();
  parts.upper = { dx: upperDx, dy: upperDy };
  parts.front = { dx: Math.round(fr.legF.dx), lift: Math.round(fr.legF.lift ?? 0) };
  parts.back = { dx: Math.round(fr.legB.dx), lift: Math.round(fr.legB.lift ?? 0) };
  let f = compose(parts);

  const shoulderY = LEG_TOP - 14 + upperDy;
  const chestX = ANCHOR_X + upperDx;

  switch (pose) {
    case 'idle':
      f = compose(parts); // лёгкое дыхание уже в upperDy
      break;
    case 'walk':
      // Классический beat-'em-up шаг: широкий / пронос / смена опоры / обратный пронос.
      f = compose(parts);
      break;
    case 'talk': {
      // жест рукой на 3 px
      if (phase >= 0.4) punch(f, chestX, shoulderY + 2, 5, 2);
      break;
    }
    case 'jab':
      punch(f, chestX, shoulderY + 1, 6, 2);
      break;
    case 'straight':
      punch(f, chestX, shoulderY + 1, 8, 2);
      break;
    case 'swing':
      punch(f, chestX, shoulderY, 7, 3);
      break;
    case 'attack':
      punch(f, chestX, shoulderY + 1, 9, 3);
      break;
    case 'telegraph':
      punch(f, chestX - 2, shoulderY + 2, 3, 2);
      break;
    case 'lowkick':
      kickShoe(f, ANCHOR_X - 4, ANCHOR_Y - 5, 5);
      break;
    case 'jumpkick':
      kickShoe(f, ANCHOR_X - 4, ANCHOR_Y - 12, 6);
      break;
    case 'jump':
      f = tuckLegs(f, 4);
      break;
    case 'dodge':
      f = tuckLegs(f, 1);
      break;
    case 'dead':
    case 'knockdown':
      f = rotateDown(f);
      break;
    default:
      break;
  }
  return f;
}

// ─── 6. Запись атласа ──────────────────────────────────────────────────────

const outPath = process.argv[2] ?? 'public/assets/sprites/courier.png';
const sheet = new PNG({ width: ATLAS_W, height: ATLAS_H });
sheet.data.fill(0);

function stamp(_pose: PoseName, row: number, col: number, f: Frame): void {
  const ox = col * CELL_W;
  const oy = row * CELL_H;
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) {
      const p = f.pix(x, y);
      if (!p) continue;
      const i = ((oy + y) * ATLAS_W + (ox + x)) * 4;
      sheet.data[i] = p[0];
      sheet.data[i + 1] = p[1];
      sheet.data[i + 2] = p[2];
      sheet.data[i + 3] = p[3];
    }
  }
}

POSE_ROWS.forEach((pose, row) => {
  const frames = pose === 'walk' ? 4 : pose === 'idle' || pose === 'talk' ? 2 : 1;
  for (let col = 0; col < frames; col++) {
    let phase: number;
    if (pose === 'walk') phase = col / 4;
    else if (pose === 'idle') phase = col === 0 ? 0 : 0.5; // col 1 — дыхание груди на 1px
    else if (pose === 'talk') phase = col === 0 ? 0 : 0.6;
    else phase = FIXED_PHASE[pose] ?? 0.25;
    stamp(pose, row, col, buildFrame(pose, phase));
  }
  // Незанятые ячейки строки остаются прозрачными.
});

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, PNG.sync.write(sheet));
console.log(
  `courier.png собрана: ${ATLAS_W}x${ATLAS_H}, ${ROWS} строк; базовый спрайт ${BASE.w}x${BASE.h} px ` +
    `(x0=${BASE_X0}, splitX=${SPLIT_X.toFixed(1)}, legsY=${LEG_TOP}).`,
);
