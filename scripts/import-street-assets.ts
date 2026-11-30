import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const OUT_DIR = 'public/assets/props';

interface SpriteObj {
  w: number;
  h: number;
  rgba: Uint8Array;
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

/** Извлекает отдельные объекты слева направо, сверху вниз */
function extractObjects(path: string, minSpanX = 45, minSpanY = 45): SpriteObj[] {
  const { width: sw, height: sh, data: sd } = decodeAny(path);
  const mask = new Uint8Array(sw * sh);
  const rowCounts = new Uint32Array(sh);

  // Деликатный хромакей: убираем только яркий кислотно-зелёный фон #00FF00, сохраняя тёмную хвою ёлки и зелёный бак!
  for (let y = 6; y < sh - 6; y++) {
    for (let x = 6; x < sw - 6; x++) {
      const i = (y * sw + x) * 4;
      const r = sd.at(i) ?? 0;
      const g = sd.at(i + 1) ?? 0;
      const b = sd.at(i + 2) ?? 0;
      const isChroma = g > 140 && g > r * 1.75 && g > b * 1.75 && r < 115 && b < 115;
      if (!isChroma) {
        mask[y * sw + x] = 1;
        rowCounts[y] = (rowCounts.at(y) ?? 0) + 1;
      }
    }
  }

  const out: SpriteObj[] = [];
  const rowBands = findSegments(rowCounts, sh, 10, minSpanY);

  for (const rb of rowBands) {
    const colCounts = new Uint32Array(sw);
    for (let y = rb.a; y <= rb.b; y++) {
      for (let x = 0; x < sw; x++) {
        if (mask.at(y * sw + x)) colCounts[x] = (colCounts.at(x) ?? 0) + 1;
      }
    }
    const colBands = findSegments(colCounts, sw, 8, minSpanX);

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

      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const sx = minX + dx;
          const sy = minY + dy;
          if (!mask.at(sy * sw + sx)) continue;

          const si = (sy * sw + sx) * 4;
          const r = sd.at(si) ?? 0;
          let g = sd.at(si + 1) ?? 0;
          const b = sd.at(si + 2) ?? 0;
          if (g > 120 && g > r * 1.6 && g > b * 1.6) g = Math.max(r, b);

          const di = (dy * w + dx) * 4;
          rgba[di] = r;
          rgba[di + 1] = g;
          rgba[di + 2] = b;
          rgba[di + 3] = 255;
        }
      }
      out.push({ w, h, rgba });
    }
  }
  return out;
}

function saveScaled(obj: SpriteObj, outName: string, targetH: number): void {
  const scale = targetH / obj.h;
  const tw = Math.max(1, Math.round(obj.w * scale));
  const th = Math.max(1, Math.round(obj.h * scale));
  const png = new PNG({ width: tw, height: th });

  for (let dy = 0; dy < th; dy++) {
    const sy = Math.min(obj.h - 1, Math.floor(((dy + 0.5) / th) * obj.h));
    for (let dx = 0; dx < tw; dx++) {
      const sx = Math.min(obj.w - 1, Math.floor(((dx + 0.5) / tw) * obj.w));
      const si = (sy * obj.w + sx) * 4;
      const di = (dy * tw + dx) * 4;
      png.data[di] = obj.rgba.at(si) ?? 0;
      png.data[di + 1] = obj.rgba.at(si + 1) ?? 0;
      png.data[di + 2] = obj.rgba.at(si + 2) ?? 0;
      png.data[di + 3] = obj.rgba.at(si + 3) ?? 0;
    }
  }

  writeFileSync(`${OUT_DIR}/${outName}.png`, PNG.sync.write(png));
  console.log(`Сохранён ${outName}.png (${tw}x${th} px)`);
}

mkdirSync(OUT_DIR, { recursive: true });

// 1. Пятиэтажка (высота 172 физических px -> дверь ~34px, отлично совпадает с Курьером 46px!)
if (existsSync('tmp/giga-panelka-5floor.jpeg')) {
  const list = extractObjects('tmp/giga-panelka-5floor.jpeg');
  if (list.at(0)) saveScaled(list.at(0)!, 'building_panelka5', 430);
}

// 2. Двухэтажный блок с магазином "Продукты 24" (высота 82 физических px)
if (existsSync('tmp/giga-panelka-2floor.jpeg')) {
  const list = extractObjects('tmp/giga-panelka-2floor.jpeg');
  if (list.at(0)) saveScaled(list.at(0)!, 'building_produkty24', 160);
}

// 3. Стартовая "Чайхана" и киоск "Шаурма 24" (высота 56 и 48 физических px)
if (existsSync('tmp/giga-chayhana.jpeg')) {
  const list = extractObjects('tmp/giga-chayhana.jpeg');
  if (list.at(0)) saveScaled(list.at(0)!, 'building_chayhana', 92);
  if (list.at(1)) saveScaled(list.at(1)!, 'building_shaurma', 76);
}

// 4. Автобусная остановка (высота 52 физических px — чуть выше Курьера)
if (existsSync('tmp/giga-busstop.jpeg')) {
  const list = extractObjects('tmp/giga-busstop.jpeg');
  if (list.at(0)) saveScaled(list.at(0)!, 'prop_busstop', 76);
}

npx tsx scripts/import-street-assets.ts

