import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs'; // или если pngjs еще не ставил: npm i -D pngjs @types/pngjs

const srcPath = process.argv[2] ?? 'tmp/giga-courier.jpeg';
const sheetPath = process.argv[3] ?? 'public/assets/sprites/courier.png';
const targetH = Number(process.argv[4] ?? 46); // 46 физических px = 23 логических px (рост под двери Чайханы)

const rawJpg = jpeg.decode(readFileSync(srcPath), { useTArray: true });
const { width: sw, height: sh, data: sd } = rawJpg;

// 1. Чистый хромакей: убираем только ярко-зеленый фон #00FF00, не трогая синюю куртку и черную кепку
const mask = new Uint8Array(sw * sh);
let minX = sw, minY = sh, maxX = 0, maxY = 0;

for (let y = 0; y < sh; y++) {
  for (let x = 0; x < sw; x++) {
    const i = (y * sw + x) * 4;
    const r = sd[i]!, g = sd[i + 1]!, b = sd[i + 2]!;
    const isGreen = g > 110 && g > r * 1.35 && g > b * 1.35;
    if (!isGreen) {
      mask[y * sw + x] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}

const bw = maxX - minX + 1;
const bh = maxY - minY + 1;
const targetW = Math.max(1, Math.round((bw / bh) * targetH));

// 2. Строгий Nearest-Neighbor даунскейл в ячейку 64x96 (ступни в Y=88, центр в X=32)
const CELL_W = 64, CELL_H = 96, ANCHOR_X = 32, ANCHOR_Y = 88;
const sheet = PNG.sync.read(readFileSync(sheetPath));

function stampFrame(col: number, bobY: number): void {
  const ox = col * CELL_W;
  // Очищаем целевую ячейку
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) {
      const idx = (y * sheet.width + (ox + x)) * 4;
      sheet.data[idx] = sheet.data[idx + 1] = sheet.data[idx + 2] = sheet.data[idx + 3] = 0;
    }
  }

  const startX = Math.round(ANCHOR_X - targetW / 2) + 2; // +2px компенсация короба за спиной
  const startY = ANCHOR_Y - targetH + bobY;

  for (let dy = 0; dy < targetH; dy++) {
    // В 2-м кадре idle (bobY=1) ноги ниже колен оставляем стоять на земле
    const actualDy = bobY > 0 && dy > targetH * 0.72 ? dy - bobY : dy;
    const sy = Math.min(maxY, minY + Math.floor(((actualDy + 0.5) / targetH) * bh));

    for (let dx = 0; dx < targetW; dx++) {
      const sx = Math.min(maxX, minX + Math.floor(((dx + 0.5) / targetW) * bw));
      if (!mask[sy * sw + sx]) continue;

      const si = (sy * sw + sx) * 4;
      const r = sd[si]!, b = sd[si + 2]!;
      let g = sd[si + 1]!;
      // Убираем зеленый отлив JPEG только если зеленый доминирует
      if (g > r && g > b) g = Math.round((r + b) / 2);

      const tx = ox + startX + dx;
      const ty = startY + dy;
      if (tx < ox || tx >= ox + CELL_W || ty < 0 || ty >= CELL_H) continue;

      const di = (ty * sheet.width + tx) * 4;
      sheet.data[di] = r;
      sheet.data[di + 1] = g;
      sheet.data[di + 2] = b;
      sheet.data[di + 3] = 255;
    }
  }
}

stampFrame(0, 0); // idle кадр 0
stampFrame(1, 1); // idle кадр 1 (легкое дыхание корпусом)

writeFileSync(sheetPath, PNG.sync.write(sheet));
console.log(`Готово! Вклеен четкий кадр ${targetW}x${targetH} px (из бокса ${bw}x${bh}).`);

