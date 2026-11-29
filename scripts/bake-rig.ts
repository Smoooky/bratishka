/**
 * Bake Rig → PNG-атлас Hi-Bit (2× плотность).
 *
 * Раскладка совпадает с `src/gfx/sprites/sheets.ts`:
 *   кадр 64×96, ступни в (col*64 + 32, row*96 + 88), атлас 256×1536.
 *
 * Запуск (`--grid` — сетка ячеек и линия пола Y=88):
 *   npx tsx scripts/bake-rig.ts courier
 *   npx tsx scripts/bake-rig.ts enemy_gopnik --grid --out tmp/templates/gopnik.png
 *
 * Чистый Node: свой минимальный CanvasRenderingContext2D поверх RGBA-буфера
 * и свой PNG-энкодер на `node:zlib` (без сторонних пакетов).
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SpriteSheetSpec } from '../src/gfx/atlas';
import { drawRig, type PoseName, type Rig } from '../src/gfx/sprites/rig';
import { COURIER_RIG, TIMUR_RIG } from '../src/gfx/sprites/courier';
import { CIVILIAN_RIGS } from '../src/gfx/sprites/civilians';
import { ENEMY_RIGS } from '../src/gfx/sprites/enemies';
import { BOSS_RIGS, BERGMAN_SHIRT_RIG } from '../src/gfx/sprites/bosses';
import {
  BOSS_BERGMAN_SHIRT_SHEET,
  BOSS_SHEETS,
  CHARACTER_SHEETS,
  CIVILIAN_SHEETS,
  COURIER_SHEET,
  ENEMY_SHEETS,
  TIMUR_SHEET,
} from '../src/gfx/sprites/sheets';

/** Геометрия листа — синхронно с `sheets.ts`. */
const FRAME_W = 64;
const FRAME_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const ATLAS_W = 256;
const ATLAS_H = 1536;
const COLS = ATLAS_W / FRAME_W;
const ROWS = ATLAS_H / FRAME_H;
/** Плотность пикселя: точка Rig = 2×2 пикселя атласа. */
const DENSITY = 2;

type RGBA = [number, number, number, number];

const colorCache = new Map<string, RGBA>();

/** `#rgb`, `#rrggbb`, `rgb()`, `rgba()` → [r, g, b, a]. */
function parseColor(css: string): RGBA {
  const cached = colorCache.get(css);
  if (cached) return cached;
  let out: RGBA = [255, 0, 255, 255];
  const hex = css.trim();
  if (hex.startsWith('#')) {
    const h = hex.slice(1);
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    if (v.length === 6) {
      out = [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), 255];
    }
  } else {
    const m = /^rgba?\(([^)]+)\)/.exec(hex);
    if (m) {
      const p = m[1].split(',').map((s) => parseFloat(s));
      out = [p[0] | 0, p[1] | 0, p[2] | 0, p.length > 3 ? Math.round(p[3] * 255) : 255];
    }
  }
  colorCache.set(css, out);
  return out;
}

/**
 * Минимальный мок 2D-контекста: только save/restore/translate/scale/fillRect
 * (+clearRect и globalAlpha для полупрозрачной сетки). Только оси-выравненные
 * трансформации — ровно то, что использует `drawRig`.
 */
class RasterContext {
  readonly data: Uint8Array;
  fillStyle = '#000000';
  globalAlpha = 1;
  imageSmoothingEnabled = false;
  /** Текущая матрица: a/d — масштаб, e/f — сдвиг (без поворота). */
  private a = 1;
  private d = 1;
  private e = 0;
  private f = 0;
  private stack: [number, number, number, number][] = [];

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height * 4);
  }

  save(): void {
    this.stack.push([this.a, this.d, this.e, this.f]);
  }

  restore(): void {
    const s = this.stack.pop();
    if (s) [this.a, this.d, this.e, this.f] = s;
  }

  translate(x: number, y: number): void {
    this.e += x * this.a;
    this.f += y * this.d;
  }

  scale(x: number, y: number): void {
    this.a *= x;
    this.d *= y;
  }

  /** Очистить прямоугольник в прозрачность (в текущей трансформации). */
  clearRect(x: number, y: number, w: number, h: number): void {
    const { x0, x1, y0, y1 } = this.bounds(x, y, w, h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.width + px) * 4;
        this.data[i] = 0;
        this.data[i + 1] = 0;
        this.data[i + 2] = 0;
        this.data[i + 3] = 0;
      }
    }
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    if (this.globalAlpha <= 0) return;
    const [r, g, b, ca] = parseColor(this.fillStyle);
    const sa = (ca / 255) * this.globalAlpha;
    if (sa <= 0) return;
    const { x0, x1, y0, y1 } = this.bounds(x, y, w, h);
    const data = this.data;
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const i = (py * this.width + px) * 4;
        const da = data[i + 3] / 255;
        const outA = sa + da * (1 - sa);
        if (outA <= 0) continue;
        data[i] = Math.round((r * sa + data[i] * da * (1 - sa)) / outA);
        data[i + 1] = Math.round((g * sa + data[i + 1] * da * (1 - sa)) / outA);
        data[i + 2] = Math.round((b * sa + data[i + 2] * da * (1 - sa)) / outA);
        data[i + 3] = Math.round(outA * 255);
      }
    }
  }

  /** Целочисленные границы заливки в пикселях буфера (с учётом минус-масштаба). */
  private bounds(x: number, y: number, w: number, h: number): { x0: number; x1: number; y0: number; y1: number } {
    const xa = this.e + x * this.a;
    const xb = this.e + (x + w) * this.a;
    const ya = this.f + y * this.d;
    const yb = this.f + (y + h) * this.d;
    return {
      x0: Math.max(0, Math.round(Math.min(xa, xb))),
      x1: Math.min(this.width, Math.round(Math.max(xa, xb))),
      y0: Math.max(0, Math.round(Math.min(ya, yb))),
      y1: Math.min(this.height, Math.round(Math.max(ya, yb))),
    };
  }
}

// ─── PNG (RGBA8, фильтр 0 на строку) ────────────────────────────────────────

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(rgba: Uint8Array, width: number, height: number): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ─── Реестр «лист → Rig» ────────────────────────────────────────────────────

function buildRigRegistry(): Record<string, Rig> {
  const reg: Record<string, Rig> = {
    [COURIER_SHEET.id]: COURIER_RIG,
    [TIMUR_SHEET.id]: TIMUR_RIG,
    [BOSS_BERGMAN_SHIRT_SHEET.id]: BERGMAN_SHIRT_RIG,
  };
  CIVILIAN_SHEETS.forEach((spec, i) => {
    reg[spec.id] = CIVILIAN_RIGS[i];
  });
  for (const [name, spec] of Object.entries(ENEMY_SHEETS)) {
    reg[spec.id] = ENEMY_RIGS[name as keyof typeof ENEMY_RIGS];
  }
  for (const [name, spec] of Object.entries(BOSS_SHEETS)) {
    reg[spec.id] = BOSS_RIGS[name as keyof typeof BOSS_RIGS];
  }
  return reg;
}

function findSheet(id: string): SpriteSheetSpec | undefined {
  return CHARACTER_SHEETS.find((s) => s.id === id);
}

// ─── Отрисовка ──────────────────────────────────────────────────────────────

/** Полупрозрачная сетка ячеек 64×96 + линия пола Y=88. */
function drawGrid(ctx: RasterContext): void {
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffffff';
  for (let col = 0; col <= COLS; col++) ctx.fillRect(col * FRAME_W, 0, 1, ATLAS_H);
  for (let row = 0; row <= ROWS; row++) ctx.fillRect(0, row * FRAME_H, ATLAS_W, 1);

  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#ff7b00';
  for (let row = 0; row < ROWS; row++) ctx.fillRect(0, row * FRAME_H + ANCHOR_Y, ATLAS_W, 1);
  // перекрестья-маркеры ступней
  ctx.globalAlpha = 0.55;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      ctx.fillRect(col * FRAME_W + ANCHOR_X, row * FRAME_H + ANCHOR_Y - 3, 1, 7);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
}

/** Все 16 строк POSE_ROWS и кадры анимации листа в сетку 64×96 при 2×. */
function bake(newCtx: RasterContext, spec: SpriteSheetSpec, rig: Rig): void {
  const rows = Object.entries(spec.anims)
    .map(([pose, anim]) => ({ pose: pose as PoseName, row: anim.row, frames: Math.max(1, anim.frames) }))
    .sort((a, b) => a.row - b.row);

  for (const { pose, row, frames } of rows) {
    if (row >= ROWS) continue;
    for (let frame = 0; frame < frames && frame < COLS; frame++) {
      const phase = frames > 1 ? frame / frames : 0.25;
      newCtx.save();
      newCtx.translate(frame * FRAME_W + ANCHOR_X, row * FRAME_H + ANCHOR_Y);
      newCtx.scale(DENSITY, DENSITY);
      drawRig(newCtx as unknown as CanvasRenderingContext2D, 0, 0, 1, rig, pose, phase);
      newCtx.restore();
    }
  }
}

// ─── CLI ────────────────────────────────────────────────────────────────────

interface Cli {
  id: string;
  grid: boolean;
  out: string;
}

function parseArgs(argv: readonly string[]): Cli {
  let id = '';
  let grid = false;
  let out = '';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--grid') grid = true;
    else if (arg === '--out') {
      const next = argv[++i];
      if (!next) throw new Error('--out требует путь');
      out = next;
    } else if (arg.startsWith('--')) throw new Error(`Неизвестный флаг: ${arg}`);
    else if (id) throw new Error(`Лишний аргумент: ${arg}`);
    else id = arg;
  }
  if (!id) throw new Error(`Укажи id листа. Доступно: ${CHARACTER_SHEETS.map((s) => s.id).join(', ')}`);
  return { id, grid, out: out || `tmp/templates/${id}.png` };
}

function main(): void {
  const cli = parseArgs(process.argv.slice(2));
  const spec = findSheet(cli.id);
  if (!spec) {
    throw new Error(`Нет листа «${cli.id}». Доступно: ${CHARACTER_SHEETS.map((s) => s.id).join(', ')}`);
  }
  const rig = buildRigRegistry()[cli.id];
  if (!rig) throw new Error(`Для листа «${cli.id}» не найден Rig`);

  const ctx = new RasterContext(ATLAS_W, ATLAS_H);
  bake(ctx, spec, rig);
  if (cli.grid) drawGrid(ctx);

  mkdirSync(dirname(cli.out), { recursive: true });
  writeFileSync(cli.out, encodePng(ctx.data, ATLAS_W, ATLAS_H));
  console.log(`✓ ${cli.out} — ${cli.id}, ${ATLAS_W}×${ATLAS_H} (${COLS}×${ROWS} клеток 64×96)`);
}

main();
