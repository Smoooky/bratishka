import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const SRC_PATH = process.argv.at(2) ?? 'tmp/giga-drunk.jpeg';
const OUT_PATH = 'public/assets/sprites/enemy_drunk.png';
const CELL_W = 64;
const CELL_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const TARGET_H = 56; // Массивный мужик в дублёнке и ушанке (чуть плечистее курьера 46px)

function decodeAny(path: string): { width: number; height: number; data: Uint8Array } {
  const buf = readFileSync(path);
  if (buf.at(0) === 0x89 && buf.at(1) === 0x50) {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const jpg = jpeg.decode(buf, { useTArray: true });
  return { width: jpg.width, height: jpg.height, data: jpg.data };
}

interface ExtractedCell {
  w: number;
  h: number;
  rgba: Uint8Array;
  torsoCenterX: number;
}

const { width: sw, height: sh, data: sd } = decodeAny(SRC_PATH);
const mask = new Uint8Array(sw * sh);
const rowCounts = new Uint32Array(sh);

for (let y = 6; y < sh - 6; y++) {
  for (let x = 6; x < sw - 6; x++) {
    const i = (y * sw + x) * 4;
    const r = sd.at(i) ?? 0;
    const g = sd.at(i + 1) ?? 0;
    const b = sd.at(i + 2) ?? 0;
    const isBrightChroma = g > 140 && g > r * 1.75 && g > b * 1.75;
    if (!isBrightChroma) {
      mask[y * sw + x] = 1;
      rowCounts[y] = (rowCounts.at(y) ?? 0) + 1;
    }
  }
}

function findSegments(counts: Uint32Array, len: number, minPixels: number, minSpan: number): Array<{ a: number; b: number }> {
  const res: Array<{ a: number; b: number }> = [];
  let inside = false;
  let start = 0;
  for (let i = 0; i < len; i++) {
    const c = counts.at(i) ?? 0;
    if (!inside && c > minPixels) {
      inside = true;
      start = i;
    } else if (inside && c <= minPixels) {
      if (i - start >= minSpan) res.push({ a: start, b: i - 1 });
      inside = false;
    }
  }
  if (inside && len - start >= minSpan) res.push({ a: start, b: len - 1 });
  return res;
}

const rowBands = findSegments(rowCounts, sh, 12, 60);
const grid: ExtractedCell[][] = [];

for (const rb of rowBands) {
  const colCounts = new Uint32Array(sw);
  for (let y = rb.a; y <= rb.b; y++) {
    for (let x = 0; x < sw; x++) {
      if (mask.at(y * sw + x)) colCounts[x] = (colCounts.at(x) ?? 0) + 1;
    }
  }
  const colBands = findSegments(colCounts, sw, 6, 40);
  const rowCells: ExtractedCell[] = [];

  for (const cb of colBands) {
    let minY = rb.b, maxY = rb.a, minX = cb.b, maxX = cb.a;
    for (let y = rb.a; y <= rb.b; y++) {
      let rc = 0;
      for (let x = cb.a; x <= cb.b; x++) if (mask.at(y * sw + x)) rc++;
      if (rc >= 5) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    for (let x = cb.a; x <= cb.b; x++) {
      let cc = 0;
      for (let y = minY; y <= maxY; y++) if (mask.at(y * sw + x)) cc++;
      if (cc >= 5) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }

    const w = Math.max(1, maxX - minX + 1);
    const h = Math.max(1, maxY - minY + 1);
    const rgba = new Uint8Array(w * h * 4);
    let sumX = 0, cntX = 0;

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const sx = minX + dx;
        const sy = minY + dy;
        if (!mask.at(sy * sw + sx)) continue;

        const si = (sy * sw + sx) * 4;
        const r = sd.at(si) ?? 0;
        let g = sd.at(si + 1) ?? 0;
        const b = sd.at(si + 2) ?? 0;
        if (g > r && g > b) g = Math.round((r + b) / 2); // Despill зеленой каймы

        const di = (dy * w + dx) * 4;
        rgba[di] = r;
        rgba[di + 1] = g;
        rgba[di + 2] = b;
        rgba[di + 3] = 255;

        // Центр дубленки (без вытянутой вперед руки с бутылкой)
        if (dy > h * 0.22 && dy < h * 0.65 && dx < w * 0.68) {
          sumX += dx;
          cntX++;
        }
      }
    }
    rowCells.push({ w, h, rgba, torsoCenterX: cntX > 0 ? sumX / cntX : w * 0.42 });
  }
  grid.push(rowCells);
}

const r0 = grid.at(0) ?? [];
const r1 = grid.at(1) ?? [];

if (r0.length < 4 || r1.length < 4) {
  console.error(`Ожидалась сетка 2x4! Найдено: [${r0.length}, ${r1.length}]`);
  process.exit(1);
}

// Эталон роста берем строго от ровно стоящего 1-го кадра верхнего ряда (r0[0])!
const GLOBAL_SCALE = TARGET_H / r0.at(0)!.h;
const sheet = new PNG({ width: CELL_W * 4, height: CELL_H * 17 });

function stamp(
  row: number,
  col: number,
  cell: ExtractedCell,
  opts: { offsetX?: number; offsetY?: number; shadeLeg?: 'back' | 'front'; rotate90?: boolean } = {},
): void {
  const tw = Math.max(1, Math.round(cell.w * GLOBAL_SCALE));
  const th = Math.max(1, Math.round(cell.h * GLOBAL_SCALE));
  const ox = col * CELL_W;
  const oy = row * CELL_H;

  if (opts.rotate90) {
    const startX = Math.round(ANCHOR_X - th / 2);
    for (let dy = 0; dy < tw; dy++) {
      for (let dx = 0; dx < th; dx++) {
        const sx = Math.min(cell.w - 1, Math.floor(((tw - 1 - dy + 0.5) / tw) * cell.w));
        const sy = Math.min(cell.h - 1, Math.floor(((dx + 0.5) / th) * cell.h));
        const si = (sy * cell.w + sx) * 4;
        if ((cell.rgba.at(si + 3) ?? 0) === 0) continue;

        const tx = ox + startX + dx;
        const ty = oy + ANCHOR_Y - Math.floor(dy * 0.65) - 2;
        if (tx < ox || tx >= ox + CELL_W || ty < oy || ty >= oy + CELL_H) continue;

        const di = (ty * sheet.width + tx) * 4;
        sheet.data[di] = cell.rgba.at(si) ?? 0;
        sheet.data[di + 1] = cell.rgba.at(si + 1) ?? 0;
        sheet.data[di + 2] = cell.rgba.at(si + 2) ?? 0;
        sheet.data[di + 3] = 255;
      }
    }
    return;
  }

  const centerPx = Math.round(cell.torsoCenterX * GLOBAL_SCALE);
  const startX = ANCHOR_X - centerPx + (opts.offsetX ?? 0);
  const startY = ANCHOR_Y - th + (opts.offsetY ?? 0);

  for (let dy = 0; dy < th; dy++) {
    const sy = Math.min(cell.h - 1, Math.floor(((dy + 0.5) / th) * cell.h));
    const relY = dy / th;
    for (let dx = 0; dx < tw; dx++) {
      const sx = Math.min(cell.w - 1, Math.floor(((dx + 0.5) / tw) * cell.w));
      const si = (sy * spriteW(cell) + sx) * 4;
      if ((cell.rgba.at(si + 3) ?? 0) === 0) continue;

      let r = cell.rgba.at(si) ?? 0;
      let g = cell.rgba.at(si + 1) ?? 0;
      let b = cell.rgba.at(si + 2) ?? 0;

      if (relY > 0.62 && opts.shadeLeg) {
        const relX = dx / tw;
        const hit = (opts.shadeLeg === 'back' && relX < 0.48) || (opts.shadeLeg === 'front' && relX >= 0.48);
        if (hit) {
          r = Math.round(r * 0.72);
          g = Math.round(g * 0.72);
          b = Math.round(b * 0.76);
        }
      }

      const tx = ox + startX + dx;
      const ty = oy + startY + dy;
      if (tx < ox || tx >= ox + CELL_W || ty < oy || ty >= oy + CELL_H) continue;

      const di = (ty * sheet.width + tx) * 4;
      sheet.data[di] = r;
      sheet.data[di + 1] = g;
      sheet.data[di + 2] = b;
      sheet.data[di + 3] = 255;
    }
  }
}

function spriteW(c: ExtractedCell): number {
  return c.w;
}

const cStand = r0.at(0)!;     // Ровная стойка с бутылкой у груди
const cStride1 = r0.at(1)!;   // Широкий шаг 1
const cRecoil = r0.at(2)!;    // Отклонился назад с поднятым коленом (супер для hurt и пинка!)
const cStride2 = r0.at(3)!;   // Широкий шаг 2

const cOverhead = r1.at(0)!;  // Двуручный замах бутылкой над головой (telegraph!)
const cBottleJab = r1.at(1)!; // Выпад бутылкой далеко вперед
const cPunch = r1.at(2)!;     // Прямой удар кулаком
const cAdvance = r1.at(3)!;   // Плотный шаг в полуприседе

// 0: idle (спокойная стойка + агрессивная подача вперед)
stamp(0, 0, cStand);
stamp(0, 1, cAdvance);

// 1: walk (плавный цикл: средний шаг -> широкий -> пронос -> широкий с чередованием тени ног!)
stamp(1, 0, cAdvance, { shadeLeg: 'back' });
stamp(1, 1, cStride1, { shadeLeg: 'back' });
stamp(1, 2, cStand, { shadeLeg: 'front' });
stamp(1, 3, cStride2, { shadeLeg: 'front' });

// 2: talk
stamp(2, 0, cStand);
stamp(2, 1, cAdvance);

// 3..6: удары (jab, straight, lowkick, swing)
stamp(3, 0, cPunch, { offsetX: 2 });
stamp(4, 0, cBottleJab, { offsetX: 4 });
stamp(5, 0, cRecoil, { offsetX: 2 });
stamp(6, 0, cBottleJab, { offsetX: 4 });

// 7..8: jump, jumpkick
stamp(7, 0, cRecoil, { offsetY: -3 });
stamp(8, 0, cBottleJab, { offsetX: 3, offsetY: -2 });

// 9..11: hurt, dodge, dead
stamp(9, 0, cRecoil, { offsetX: -3 });
stamp(10, 0, cAdvance);
stamp(11, 0, cStand, { rotate90: true });

// 12..15: главные боевые состояния ИИ врага (telegraph -> attack -> hitstun -> knockdown)
stamp(12, 0, cOverhead, { offsetX: -1 }); // Замах бутылкой над головой перед ударом!
stamp(13, 0, cBottleJab, { offsetX: 4 }); // Удар бутылкой вперед!
stamp(14, 0, cRecoil, { offsetX: -3 });   // Отшатнулся назад при попадании игрока!
stamp(15, 0, cRecoil, { rotate90: true }); // Рухнул на снег в нокауте!

// 16: run
stamp(16, 0, cAdvance, { shadeLeg: 'back' });
stamp(16, 1, cStride1, { shadeLeg: 'back' });
stamp(16, 2, cAdvance, { shadeLeg: 'front' });
stamp(16, 3, cStride2, { shadeLeg: 'front' });

writeFileSync(OUT_PATH, PNG.sync.write(sheet));
console.log(`Готово! Дебошир в ушанке записан в ${OUT_PATH} (рост ${TARGET_H}px, замах бутылкой в telegraph, выпад в attack).`);

