import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const SRC_PATH = process.argv.at(2) ?? 'tmp/giga-cars-modern.jpeg';
const OUT_DIR = 'public/assets/props';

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

const { width: sw, height: sh, data: sd } = decodeAny(SRC_PATH);
const mask = new Uint8Array(sw * sh);
const rowCounts = new Uint32Array(sh);

// Убираем хромакей #00FF00, сохраняя жёлтый кузов и зелёную полосу такси
for (let y = 6; y < sh - 6; y++) {
  for (let x = 6; x < sw - 6; x++) {
    const i = (y * sw + x) * 4;
    const r = sd.at(i) ?? 0;
    const g = sd.at(i + 1) ?? 0;
    const b = sd.at(i + 2) ?? 0;
    const isChroma = g > 140 && g > r * 1.65 && g > b * 1.75 && r < 110 && b < 110;
    if (!isChroma) {
      mask[y * sw + x] = 1;
      rowCounts[y] = (rowCounts.at(y) ?? 0) + 1;
    }
  }
}

interface RawCar {
  w: number;
  h: number;
  rgba: Uint8Array;
}

const cars: RawCar[] = [];
const rowBands = findSegments(rowCounts, sh, 15, 45);

for (const rb of rowBands) {
  const colCounts = new Uint32Array(sw);
  for (let y = rb.a; y <= rb.b; y++) {
    for (let x = 0; x < sw; x++) {
      if (mask.at(y * sw + x)) colCounts[x] = (colCounts.at(x) ?? 0) + 1;
    }
  }
  const colBands = findSegments(colCounts, sw, 10, 60);

  for (const cb of colBands) {
    let minY = rb.b, maxY = rb.a, minX = cb.b, maxX = cb.a;
    for (let y = rb.a; y <= rb.b; y++) {
      let rc = 0;
      for (let x = cb.a; x <= cb.b; x++) if (mask.at(y * sw + x)) rc++;
      if (rc >= 6) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    for (let x = cb.a; x <= cb.b; x++) {
      let cc = 0;
      for (let y = minY; y <= maxY; y++) if (mask.at(y * sw + x)) cc++;
      if (cc >= 6) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }

    const w = Math.max(1, maxX - minX + 1);
    const h = Math.max(1, maxY - minY + 1);
    const rgba = new Uint8Array(w * h * 4);

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const sx = minX + dx;
        const sy = minY + dy;
        if (!mask.at(sy * sw + sx)) continue;

        const si = (sy * sw + sx) * 4;
        const r = sd.at(si) ?? 0;
        let g = sd.at(si + 1) ?? 0;
        const b = sd.at(si + 2) ?? 0;
        if (g > 120 && g > r * 1.55 && g > b * 1.65) g = Math.max(r, b);

        const di = (dy * w + dx) * 4;
        rgba[di] = r;
        rgba[di + 1] = g;
        rgba[di + 2] = b;
        rgba[di + 3] = 255;
      }
    }
    cars.push({ w, h, rgba });
  }
}

if (cars.length === 0) {
  console.error('Машины не найдены! Проверь путь tmp/giga-cars-modern.jpeg.');
  process.exit(1);
}

// Эталон по седанам (~40 физических px = 20 логических px, кроссовер сам выйдет ~45px)
const minCarH = Math.min(...cars.map((c) => c.h));
const GLOBAL_SCALE = 40 / minCarH;

mkdirSync(OUT_DIR, { recursive: true });

cars.forEach((car, idx) => {
  const tw = Math.max(1, Math.round(car.w * GLOBAL_SCALE));
  const th = Math.max(1, Math.round(car.h * GLOBAL_SCALE));
  const out = new PNG({ width: tw, height: th });

  for (let dy = 0; dy < th; dy++) {
    const sy = Math.min(car.h - 1, Math.floor(((dy + 0.5) / th) * car.h));
    for (let dx = 0; dx < tw; dx++) {
      const sx = Math.min(car.w - 1, Math.floor(((dx + 0.5) / tw) * car.w));
      const si = (sy * car.w + sx) * 4;
      const di = (dy * tw + dx) * 4;
      out.data[di] = car.rgba.at(si) ?? 0;
      out.data[di + 1] = car.rgba.at(si + 1) ?? 0;
      out.data[di + 2] = car.rgba.at(si + 2) ?? 0;
      out.data[di + 3] = car.rgba.at(si + 3) ?? 0;
    }
  }

  writeFileSync(`${OUT_DIR}/car_${idx}.png`, PNG.sync.write(out));
});

console.log(`Готово! Нарезано машин: ${cars.length} шт. в ${OUT_DIR}/car_0.png .. car_${cars.length - 1}.png`);

