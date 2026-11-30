import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const OUT_DIR = 'public/assets/sprites';
const CELL_W = 64;
const CELL_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;

interface ExtractedCell {
  w: number;
  h: number;
  rgba: Uint8Array;
  torsoCenterX: number;
}

function decodeAny(path: string): { width: number; height: number; data: Uint8Array } {
  const buf = readFileSync(path);
  if (buf.at(0) === 0x89 && buf.at(1) === 0x50) {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const jpg = jpeg.decode(buf, { useTArray: true });
  return { width: jpg.width, height: jpg.height, data: jpg.data };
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

/** Извлекает ряды фигур, автоматически вырезая хромакей #00FF00 и длинные чёрные рамки таблицы */
function extractGrid(path: string): ExtractedCell[][] {
  const { width: sw, height: sh, data: sd } = decodeAny(path);
  const mask = new Uint8Array(sw * sh);
  const rowCounts = new Uint32Array(sh);

  for (let y = 6; y < sh - 6; y++) {
    let darkRowPixels = 0;
    for (let x = 6; x < sw - 6; x++) {
      const i = (y * sw + x) * 4;
      const r = sd.at(i) ?? 0;
      const g = sd.at(i + 1) ?? 0;
      const b = sd.at(i + 2) ?? 0;
      const isGreen = g > 130 && g > r * 1.65 && g > b * 1.65;
      if (!isGreen) {
        mask[y * sw + x] = 1;
        rowCounts[y] = (rowCounts.at(y) ?? 0) + 1;
        if (r < 45 && g < 45 && b < 45) darkRowPixels++;
      }
    }
    // Если вся строка поперёк картинки — сплошная чёрная линия сетки (>65% ширины), стираем её!
    if (darkRowPixels > sw * 0.65) {
      for (let x = 0; x < sw; x++) mask[y * sw + x] = 0;
      rowCounts[y] = 0;
    }
  }

  // Стираем вертикальные чёрные линии сетки (>65% высоты)
  for (let x = 6; x < sw - 6; x++) {
    let darkColPixels = 0;
    for (let y = 6; y < sh - 6; y++) {
      if (!mask.at(y * sw + x)) continue;
      const i = (y * sw + x) * 4;
      if ((sd.at(i) ?? 0) < 45 && (sd.at(i + 1) ?? 0) < 45 && (sd.at(i + 2) ?? 0) < 45) darkColPixels++;
    }
    if (darkColPixels > sh * 0.65) {
      for (let y = 0; y < sh; y++) mask[y * sw + x] = 0;
    }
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
    const colBands = findSegments(colCounts, sw, 6, 35);
    const cells: ExtractedCell[] = [];

    for (const cb of colBands) {
      let minY = rb.b, maxY = rb.a, minX = cb.b, maxX = cb.a;
      for (let y = rb.a; y <= rb.b; y++) {
        let rc = 0;
        for (let x = cb.a; x <= cb.b; x++) if (mask.at(y * sw + x)) rc++;
        if (rc >= 4) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      for (let x = cb.a; x <= cb.b; x++) {
        let cc = 0;
        for (let y = minY; y <= maxY; y++) if (mask.at(y * sw + x)) cc++;
        if (cc >= 4) {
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
          if (g > r && g > b) g = Math.round((r + b) / 2);

          const di = (dy * w + dx) * 4;
          rgba[di] = r;
          rgba[di + 1] = g;
          rgba[di + 2] = b;
          rgba[di + 3] = 255;

          if (dy > h * 0.2 && dy < h * 0.65) {
            sumX += dx;
            cntX++;
          }
        }
      }
      cells.push({ w, h, rgba, torsoCenterX: cntX > 0 ? sumX / cntX : w * 0.5 });
    }
    if (cells.length >= 4) grid.push(cells);
  }
  return grid;
}

function buildCivilianSheet(outName: string, frames: ExtractedCell[], targetH: number): void {
  const f0 = frames.at(0)!;
  const f1 = frames.at(1)!;
  const f2 = frames.at(2)!;
  const f3 = frames.at(3)!;

  const refH = Math.max(f0.h, f1.h, f2.h, f3.h);
  const scale = targetH / refH;
  const sheet = new PNG({ width: CELL_W * 4, height: CELL_H * 17 });

  const stamp = (row: number, col: number, cell: ExtractedCell, shadeLeg?: 'back' | 'front'): void => {
    const tw = Math.max(1, Math.round(cell.w * scale));
    const th = Math.max(1, Math.round(cell.h * scale));
    const ox = col * CELL_W;
    const oy = row * CELL_H;
    const startX = ANCHOR_X - Math.round(cell.torsoCenterX * scale);
    const startY = ANCHOR_Y - th;

    for (let dy = 0; dy < th; dy++) {
      const sy = Math.min(cell.h - 1, Math.floor(((dy + 0.5) / th) * cell.h));
      const relY = dy / th;
      for (let dx = 0; dx < tw; dx++) {
        const sx = Math.min(cell.w - 1, Math.floor(((dx + 0.5) / tw) * cell.w));
        const si = (sy * cell.w + sx) * 4;
        if ((cell.rgba.at(si + 3) ?? 0) === 0) continue;

        let r = cell.rgba.at(si) ?? 0;
        let g = cell.rgba.at(si + 1) ?? 0;
        let b = cell.rgba.at(si + 2) ?? 0;

        if (relY > 0.62 && shadeLeg) {
          const relX = dx / tw;
          const hit = (shadeLeg === 'back' && relX < 0.48) || (shadeLeg === 'front' && relX >= 0.48);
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
  };

  // Заполняем мирные позы (idle, walk, talk) + базовый fallback на остальные строки
  for (let r = 0; r < 17; r++) {
    stamp(r, 0, f0);
  }
  stamp(0, 0, f0);
  stamp(0, 1, f2);

  stamp(1, 0, f2, 'back');
  stamp(1, 1, f1, 'back');
  stamp(1, 2, f0, 'front');
  stamp(1, 3, f3, 'front');

  stamp(2, 0, f0);
  stamp(2, 1, f2);

  stamp(16, 0, f2, 'back');
  stamp(16, 1, f1, 'back');
  stamp(16, 2, f0, 'front');
  stamp(16, 3, f3, 'front');

  writeFileSync(`${OUT_DIR}/${outName}.png`, PNG.sync.write(sheet));
  console.log(`Собран ${outName}.png (рост ${targetH}px)`);
}

// 1. Женщина с пакетом (верхний ряд из tmp/giga-woman.jpeg)
if (existsSync('tmp/giga-woman.jpeg')) {
  const gWoman = extractGrid('tmp/giga-woman.jpeg');
  if (gWoman.at(0)) buildCivilianSheet('civilian_0', gWoman.at(0)!, 45);
}

// 2. Дед (берём tmp/giga-ded.jpeg или нижний ряд из tmp/giga-ded-walk.jpeg)
const dedPath = existsSync('tmp/giga-ded.jpeg') ? 'tmp/giga-ded.jpeg' : 'tmp/giga-ded-walk.jpeg';
if (existsSync(dedPath)) {
  const gDed = extractGrid(dedPath);
  const dedRow = gDed.length > 1 ? gDed.at(1)! : gDed.at(0)!;
  if (dedRow) buildCivilianSheet('civilian_1', dedRow, 45);
}

// 3. Студент в горчичной парке (tmp/giga-student.jpeg)
if (existsSync('tmp/giga-student.jpeg')) {
  const gStudent = extractGrid('tmp/giga-student.jpeg');
  if (gStudent.at(0)) buildCivilianSheet('civilian_2', gStudent.at(0)!, 46);
}

