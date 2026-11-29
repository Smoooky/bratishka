/* Листы персонажей: сетка риг × поза в PNG для визуальной сверки. */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { drawRig, type PoseName, type Rig } from '../src/gfx/sprites/rig';
import { COURIER_RIG, TIMUR_RIG } from '../src/gfx/sprites/courier';
import { ENEMY_RIGS } from '../src/gfx/sprites/enemies';
import { BOSS_RIGS } from '../src/gfx/sprites/bosses';
import { CIVILIAN_RIGS } from '../src/gfx/sprites/civilians';

const W = 15 * 72;
const H = 18 * 64;

function parseColor(c: string): [number, number, number, number] {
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
  fillStyle = '#000';
  globalAlpha = 1;
  private tx = 0;
  private ty = 0;
  private sx = 1;
  private sy = 1;
  private stack: [number, number, number, number][] = [];
  save(): void {
    this.stack.push([this.tx, this.ty, this.sx, this.sy]);
  }
  restore(): void {
    const s = this.stack.pop();
    if (s) [this.tx, this.ty, this.sx, this.sy] = s;
  }
  translate(x: number, y: number): void {
    this.tx += x * this.sx;
    this.ty += y * this.sy;
  }
  scale(x: number, y: number): void {
    this.sx *= x;
    this.sy *= y;
  }
  rotate(): void {}
  fillRect(x: number, y: number, w: number, h: number): void {
    const X = x * this.sx + this.tx;
    const Y = y * this.sy + this.ty;
    const Wd = w * Math.abs(this.sx);
    const Hd = h * Math.abs(this.sy);
    const x0 = this.sx >= 0 ? X : X - Wd;
    const col = parseColor(this.fillStyle);
    for (let py = Math.floor(Y); py < Math.ceil(Y + Hd); py++) {
      for (let px2 = Math.floor(x0); px2 < Math.ceil(x0 + Wd); px2++) {
        if (px2 < 0 || py < 0 || px2 >= W || py >= H) continue;
        const i = (py * W + px2) * 4;
        const a = (col[3] / 255) * this.globalAlpha;
        this.buf[i] = Math.round(col[0] * a + this.buf[i] * (1 - a));
        this.buf[i + 1] = Math.round(col[1] * a + this.buf[i + 1] * (1 - a));
        this.buf[i + 2] = Math.round(col[2] * a + this.buf[i + 2] * (1 - a));
        this.buf[i + 3] = 255;
      }
    }
  }
}

function crc32(buf: Buffer): number {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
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

// лист: строки — персонажи, столбцы — позы
const POSES: PoseName[] = ['idle', 'walk', 'jab', 'straight', 'lowkick', 'swing', 'telegraph', 'attack', 'hurt', 'dodge', 'jump', 'jumpkick', 'hitstun', 'knockdown', 'dead'];
const RIGS: [string, Rig][] = [
  ['courier', COURIER_RIG],
  ['timur', TIMUR_RIG],
  ...Object.entries(ENEMY_RIGS),
  ...Object.entries(BOSS_RIGS),
  ...CIVILIAN_RIGS.map((r, i) => [`civ${i}`, r] as [string, Rig]),
];

const r = new Raster();
// фон листа — тёмный, «пол» под каждым персонажем
const ctx = r as unknown as CanvasRenderingContext2D;
r.fillStyle = '#0d1326';
r.fillRect(0, 0, W, H);

const cellW = Math.floor(W / POSES.length);
const cellH = Math.floor(H / RIGS.length);
RIGS.forEach(([, rig], row) => {
  POSES.forEach((pose, col2) => {
    const cx = col2 * cellW + Math.floor(cellW / 2);
    const cy = row * cellH + cellH - 6;
    // пол
    r.fillStyle = '#1b2340';
    r.fillRect(col2 * cellW + 2, cy, cellW - 4, 1);
    drawRig(ctx, cx, cy, 1, rig, pose, 0.25);
  });
});

mkdirSync('/tmp/opencode/shots', { recursive: true });
writeFileSync('/tmp/opencode/shots/character_sheet.png', encodePng(r.buf));
console.log(`✓ character_sheet.png: ${RIGS.length} персонажей × ${POSES.length} поз`);
console.log('строки:', RIGS.map(([n]) => n).join(', '));
console.log('столбцы:', POSES.join(', '));
