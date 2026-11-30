import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const SRC_PATH = process.argv.at(2) ?? 'tmp/midground_butovo.png';
const OUT_PATH = process.argv.at(3) ?? 'public/assets/bg/act1_midground.png';
const TARGET_H = Number(process.argv.at(4) ?? 104); // 76 физических px (= 38 логических px при scale 0.5)

function decodeAny(file: string): { width: number; height: number; data: Uint8Array } {
  const buf = readFileSync(file);
  if (buf.at(0) === 0x89 && buf.at(1) === 0x50) {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const jpg = jpeg.decode(buf, { useTArray: true });
  return { width: jpg.width, height: jpg.height, data: jpg.data };
}

const { width: sw, height: sh, data: sd } = decodeAny(SRC_PATH);
let minY = sh;
let maxY = -1;

// Хромакей #00FF00 + despill зелёных ореолов вокруг веток
for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    const i = (y * sw + x) * 4;
    const r = sd.at(i) ?? 0;
    const g = sd.at(i + 1) ?? 0;
    const b = sd.at(i + 2) ?? 0;
    const greenExcess = g - Math.max(r, b);
    if (g > 110 && greenExcess > 35) {
      sd[i + 3] = 0;
      continue;
    }
    if (greenExcess > 0) sd[i + 1] = Math.max(r, b);
    if ((sd.at(i + 3) ?? 0) > 8) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}

if (maxY < 0) throw new Error('Спрайт не найден: после хромакея нет непрозрачных пикселей');
const cropH = maxY - minY + 1;
const tw = Math.max(1, Math.round((sw / cropH) * TARGET_H));
const png = new PNG({ width: tw, height: TARGET_H });

// Ресайз с сохранением пропорций, nearest: берём центр исходного пикселя
for (let dy = 0; dy < TARGET_H; dy++) {
  const sy = minY + Math.min(cropH - 1, Math.floor(((dy + 0.5) / TARGET_H) * cropH));
  for (let dx = 0; dx < tw; dx++) {
    const sx = Math.min(sw - 1, Math.floor(((dx + 0.5) / tw) * sw));
    const si = (sy * sw + sx) * 4;
    const di = (dy * tw + dx) * 4;
    png.data[di] = sd.at(si) ?? 0;
    png.data[di + 1] = sd.at(si + 1) ?? 0;
    png.data[di + 2] = sd.at(si + 2) ?? 0;
    png.data[di + 3] = sd.at(si + 3) ?? 0;
  }
}

mkdirSync(path.dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, PNG.sync.write(png));
console.log(`Готово: ${OUT_PATH} (${tw}x${TARGET_H} px)`);
