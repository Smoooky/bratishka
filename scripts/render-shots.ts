/* Растеризация кадров игры в PNG (без зависимостей, zlib из node). */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import {
  drawActBackground,
  drawProps,
  drawInteractable,
  drawBreakable,
  drawMandarin,
  drawCourier,
  drawEnemy,
  drawBoss,
  drawShadow,
} from '../src/gfx/render';

const W = 320;
const H = 180;

type RGBA = [number, number, number, number];

function parseColor(c: string): RGBA {
  if (c.startsWith('#')) {
    const h = c.slice(1);
    const v = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), 255];
  }
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (m) {
    const p = m[1].split(',').map((s) => parseFloat(s));
    return [p[0], p[1], p[2], p.length > 3 ? Math.round(p[3] * 255) : 255];
  }
  return [255, 0, 255, 255];
}

class Raster {
  buf = new Uint8Array(W * H * 4);
  fillStyle: string | Grad = '#000';
  globalAlpha = 1;
  font = '';
  textAlign = 'left';
  textBaseline = 'top';
  imageSmoothingEnabled = false;
  private stack: { tx: number; ty: number; sx: number; sy: number }[] = [];
  private tx = 0;
  private ty = 0;
  private sx = 1;
  private sy = 1;

  save(): void {
    this.stack.push({ tx: this.tx, ty: this.ty, sx: this.sx, sy: this.sy });
  }
  restore(): void {
    const s = this.stack.pop();
    if (s) {
      this.tx = s.tx;
      this.ty = s.ty;
      this.sx = s.sx;
      this.sy = s.sy;
    }
  }
  translate(x: number, y: number): void {
    this.tx += x * this.sx;
    this.ty += y * this.sy;
  }
  scale(x: number, _y: number): void {
    this.sx *= x;
    // зеркалка по X: персонажи; пиксели рисуем с учётом знака
    void _y;
  }
  rotate(_a: number): void {
    /* приближение: игнор */
  }
  beginPath(): void {}
  fill(): void {}
  createLinearGradient(_x0: number, y0: number, _x1: number, y1: number): Grad {
    return { stops: [], y0, y1 };
  }
  arc(x: number, y: number, r: number): void {
    this.ellipse(x, y, r, r);
  }
  ellipse(x: number, y: number, rx: number, ry: number): void {
    const col = this.colorAt(0);
    for (let py = Math.floor(y - ry); py <= y + ry; py++) {
      for (let px2 = Math.floor(x - rx); px2 <= x + rx; px2++) {
        const dx = (px2 - x) / (rx || 1);
        const dy = (py - y) / (ry || 1);
        if (dx * dx + dy * dy <= 1) this.put(px2, py, col);
      }
    }
  }
  fillText(_t: string, _x: number, _y: number): void {
    /* текст пропускаем */
  }
  fillRect(x: number, y: number, w: number, h: number): void {
    // мировой → экранный
    const X = x * this.sx + this.tx;
    const Y = y * this.sy + this.ty;
    const W2 = w * Math.abs(this.sx);
    const H2 = h * Math.abs(this.sy);
    const x0 = this.sx >= 0 ? X : X - W2;
    for (let py = Math.floor(Y); py < Math.ceil(Y + H2); py++) {
      for (let px2 = Math.floor(x0); px2 < Math.ceil(x0 + W2); px2++) {
        this.put(px2, py, this.colorAt(py, Y, H2));
      }
    }
  }
  private colorAt(py: number, y0 = 0, h = 1): RGBA {
    const fs = this.fillStyle;
    if (typeof fs === 'string') return parseColor(fs);
    // вертикальный градиент
    const t = h <= 1 ? 0 : Math.min(1, Math.max(0, (py - y0) / h));
    const stops = fs.stops;
    if (stops.length === 0) return [0, 0, 0, 255];
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i].t && t <= stops[i + 1].t) {
        a = stops[i];
        b = stops[i + 1];
        break;
      }
    }
    const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    const ca = parseColor(a.c);
    const cb = parseColor(b.c);
    return [
      Math.round(ca[0] + (cb[0] - ca[0]) * k),
      Math.round(ca[1] + (cb[1] - ca[1]) * k),
      Math.round(ca[2] + (cb[2] - ca[2]) * k),
      255,
    ];
  }
  private put(x: number, y: number, col: RGBA): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const a = (col[3] / 255) * this.globalAlpha;
    const i = (y * W + x) * 4;
    this.buf[i] = Math.round(col[0] * a + this.buf[i] * (1 - a));
    this.buf[i + 1] = Math.round(col[1] * a + this.buf[i + 1] * (1 - a));
    this.buf[i + 2] = Math.round(col[2] * a + this.buf[i + 2] * (1 - a));
    this.buf[i + 3] = 255;
  }
}

interface Grad {
  stops: { t: number; c: string }[];
  y0: number;
  y1: number;
}

function makeCtx(): { ctx: CanvasRenderingContext2D; raster: Raster } {
  const r = new Raster();
  const ctx = r as unknown as CanvasRenderingContext2D & { createLinearGradient: (a: number, b: number, c: number, d: number) => Grad };
  // патчим addColorStop
  const origCreate = r.createLinearGradient.bind(r);
  (ctx as unknown as Raster).createLinearGradient = (x0: number, y0: number, x1: number, y1: number): Grad => {
    const g = origCreate(x0, y0, x1, y1);
    (g as unknown as { addColorStop: (t: number, c: string) => void }).addColorStop = (t: number, c: string) => {
      g.stops.push({ t, c });
    };
    return g;
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, raster: r };
}

// PNG encode
function crc32(buf: Buffer): number {
  let c: number;
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---- сцены ----
mkdirSync('/tmp/opencode/shots', { recursive: true });

const buildings = [
  { x: 300, sprite: 'panel_house', hasChristmasTree: true },
  { x: 900, sprite: 'shop_chaikhana', hasChristmasTree: true },
  { x: 1600, sprite: 'panel_house' },
  { x: 2300, sprite: 'shop_pawnshop', hasChristmasTree: true },
  { x: 3100, sprite: 'metro_entrance' },
];

function scene(name: string, camX: number, act: number): void {
  const { ctx, raster } = makeCtx();
  const bl = act === 2 || act === 5 || act === 6 ? undefined : buildings;
  drawActBackground(ctx, camX, act, bl);
  drawProps(ctx, camX, act, 5000);
  // мир
  (ctx as unknown as Raster).translate(-Math.floor(camX), 0);
  drawInteractable(ctx, camX + 60, 132, 'ORDER1_DOOR', 1.2, true);
  drawInteractable(ctx, camX + 240, 132, 'SCOOTER', 1.2, true);
  drawMandarin(ctx, camX + 120, 140, 1.2);
  drawBreakable(ctx, camX + 170, 150, 'crate');
  drawBreakable(ctx, camX + 200, 150, 'bin');
  drawShadow(ctx, camX + 110, 152, 12);
  drawCourier(ctx, camX + 110, 152, 1, 3.3, 'walk', false, undefined);
  drawEnemy(ctx, 'GOPNIK', camX + 150, 150, -1, 3.3, false, false, true, undefined);
  drawEnemy(ctx, 'PPS', camX + 270, 148, -1, 3.3, false, false, false, undefined);
  drawBoss(ctx, 'BOSS_COLLECTOR', camX + 290, 152, -1, true, undefined, 1);
  writeFileSync(`/tmp/opencode/shots/${name}.png`, encodePng(raster.buf));
  console.log(`✓ ${name}`);
}

scene('act0_street', 850, 0);
scene('act1_district', 1400, 1);
scene('act2_metro', 400, 2);
scene('act3_arbat', 2200, 3);
scene('act4_newarbat', 500, 4);
scene('act5_river', 900, 5);
scene('act6_penthouse', 2300, 6);
