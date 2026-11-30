import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const SRC_PATH = process.argv.at(2) ?? 'tmp/giga-skyline-act1.jpeg';
const OUT_PATH = process.argv.at(3) ?? 'public/assets/bg/act1_skyline.png';
const TARGET_H = Number(process.argv.at(4) ?? 225); // 225 физических px (= 112 логических px, scale 0.5 на холсте 640x360)

function decodeAny(path: string): { width: number; height: number; data: Uint8Array } {
  const buf = readFileSync(path);
  if (buf.at(0) === 0x89 && buf.at(1) === 0x50) {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const jpg = jpeg.decode(buf, { useTArray: true });
  return { width: jpg.width, height: jpg.height, data: jpg.data };
}

const { width: sw, height: sh, data: sd } = decodeAny(SRC_PATH);
const mask = new Uint8Array(sw * sh);
let minY = sh;
let maxY = 0;

// Вырезаем хромакей #00FF00 сверху и снизу
for (let y = 0; y < sh; y++) {
  let rowBuildings = 0;
  for (let x = 0; x < sw; x++) {
    const i = (y * sw + x) * 4;
    const r = sd.at(i) ?? 0;
    const g = sd.at(i + 1) ?? 0;
    const b = sd.at(i + 2) ?? 0;
    const isGreen = g > 115 && g > r * 1.35 && g > b * 1.35;
    if (!isGreen) {
      mask[y * sw + x] = 1;
      rowBuildings++;
    }
  }
  if (rowBuildings > sw * 0.03) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
}

const srcCropH = Math.max(1, maxY - minY + 1);
const scale = TARGET_H / srcCropH;
const outW = Math.max(1, Math.round(sw * scale));
const outH = TARGET_H;
const out = new PNG({ width: outW, height: outH });

for (let dy = 0; dy < outH; dy++) {
  const sy = Math.min(maxY, minY + Math.floor(((dy + 0.5) / outH) * srcCropH));
  for (let dx = 0; dx < outW; dx++) {
    const sx = Math.min(sw - 1, Math.floor(((dx + 0.5) / outW) * sw));
    const di = (dy * outW + dx) * 4;
    if (!mask.at(sy * sw + sx)) {
      out.data[di + 3] = 0;
      continue;
    }
    const si = (sy * sw + sx) * 4;
    const r = sd.at(si) ?? 0;
    let g = sd.at(si + 1) ?? 0;
    const b = sd.at(si + 2) ?? 0;
    // Гасим зеленый рефлекс по контуру крыш и антенн
    if (g > r && g > b) g = Math.round((r + b) / 2);

    out.data[di] = r;
    out.data[di + 1] = g;
    out.data[di + 2] = b;
    out.data[di + 3] = 255;
  }
}

mkdirSync('public/assets/bg', { recursive: true });
writeFileSync(OUT_PATH, PNG.sync.write(out));
console.log(`Готово! Панорама дальних домов сохранена в ${OUT_PATH} (${outW}x${outH} px).`);

