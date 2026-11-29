import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const OUT_PATH = 'public/assets/sprites/courier.png';
const CELL_W = 64;
const CELL_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const TARGET_H = 46;

/** Поставь true, чтобы при движении игралась стремительная лента бега giga-run.jpeg, или false для шага giga-walk.jpeg */
const USE_RUN_FOR_MOVE = true;

interface ExtractedSprite {
  w: number;
  h: number;
  rgba: Uint8Array;
  bagCenterX: number;
}

function extractStrip(path: string): ExtractedSprite[] {
  const { width: sw, height: sh, data: sd } = jpeg.decode(readFileSync(path), { useTArray: true });
  const mask = new Uint8Array(sw * sh);
  const colCounts = new Uint32Array(sw);

  for (let y = 0; y < sh; y++) {
    // Игнорируем самые края холста (рамки генератора по 8px)
    if (y < 8 || y >= sh - 8) continue;
    for (let x = 8; x < sw - 8; x++) {
      const i = (y * sw + x) * 4;
      const r = sd.at(i) ?? 0;
      const g = sd.at(i + 1) ?? 0;
      const b = sd.at(i + 2) ?? 0;
      const isGreen = g > 90 && g > r * 1.22 && g > b * 1.22;
      if (!isGreen) {
        mask[y * sw + x] = 1;
        colCounts[x] = (colCounts.at(x) ?? 0) + 1;
      }
    }
  }

  const segs: Array<{ x0: number; x1: number }> = [];
  let inSeg = false;
  let start = 0;
  for (let x = 0; x < sw; x++) {
    const cnt = colCounts.at(x) ?? 0;
    if (!inSeg && cnt > 12) {
      inSeg = true;
      start = x;
    } else if (inSeg && cnt <= 12) {
      if (x - start > 40) segs.push({ x0: start, x1: x - 1 });
      inSeg = false;
    }
  }
  if (inSeg && sw - start > 40) segs.push({ x0: start, x1: sw - 1 });

  return segs.map(({ x0, x1 }) => {
    // Защита от одиночных пылинок JPEG: строка/колонка считается телом только если в ней >= 8 пикселей!
    let minY = sh, maxY = 0;
    for (let y = 0; y < sh; y++) {
      let rowCnt = 0;
      for (let x = x0; x <= x1; x++) if (mask.at(y * sw + x)) rowCnt++;
      if (rowCnt >= 8) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    let minX = x1, maxX = x0;
    for (let x = x0; x <= x1; x++) {
      let colCnt = 0;
      for (let y = minY; y <= maxY; y++) if (mask.at(y * sw + x)) colCnt++;
      if (colCnt >= 6) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }

    const w = Math.max(1, maxX - minX + 1);
    const h = Math.max(1, maxY - minY + 1);
    const rgba = new Uint8Array(w * h * 4);

    let bagSumX = 0, bagCount = 0;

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

        const isOrangeBag = dx < w * 0.55 && r > 170 && g > 60 && g < 185 && b < 65 && r > g * 1.25;
        if (isOrangeBag) {
          bagSumX += dx;
          bagCount += 1;
        }
      }
    }

    return {
      w,
      h,
      rgba,
      bagCenterX: bagCount > 40 ? bagSumX / bagCount : w * 0.25,
    };
  });
}

const sheet = new PNG({ width: CELL_W * 4, height: CELL_H * 17 });

interface StampOpts {
  row: number;
  col: number;
  sprite: ExtractedSprite;
  stripStandingH: number;
  offsetX?: number;
  offsetY?: number;
  shadeLeg?: 'back' | 'front' | 'none';
  rotate90?: boolean;
}

function stamp(opts: StampOpts): void {
  const { row, col, sprite, stripStandingH } = opts;
  const scale = TARGET_H / stripStandingH;

  const tw = Math.max(1, Math.round(sprite.w * scale));
  const th = Math.max(1, Math.round(sprite.h * scale));

  const ox = col * CELL_W;
  const oy = row * CELL_H;

  if (opts.rotate90) {
    const startX = Math.round(ANCHOR_X - th / 2);
    for (let dy = 0; dy < tw; dy++) {
      for (let dx = 0; dx < th; dx++) {
        const sx = Math.min(sprite.w - 1, Math.floor(((tw - 1 - dy + 0.5) / tw) * sprite.w));
        const sy = Math.min(sprite.h - 1, Math.floor(((dx + 0.5) / th) * sprite.h));
        const si = (sy * sprite.w + sx) * 4;
        if ((sprite.rgba.at(si + 3) ?? 0) === 0) continue;

        const tx = ox + startX + dx;
        const ty = oy + ANCHOR_Y - Math.floor(dy * 0.65) - 2;
        if (tx < ox || tx >= ox + CELL_W || ty < oy || ty >= oy + CELL_H) continue;

        const di = (ty * sheet.width + tx) * 4;
        sheet.data[di] = sprite.rgba.at(si) ?? 0;
        sheet.data[di + 1] = sprite.rgba.at(si + 1) ?? 0;
        sheet.data[di + 2] = sprite.rgba.at(si + 2) ?? 0;
        sheet.data[di + 3] = 255;
      }
    }
    return;
  }

  const bagPx = Math.round(sprite.bagCenterX * scale);
  const startX = ANCHOR_X - 7 - bagPx + (opts.offsetX ?? 0);
  const startY = ANCHOR_Y - th + (opts.offsetY ?? 0);

  for (let dy = 0; dy < th; dy++) {
    const sy = Math.min(sprite.h - 1, Math.max(0, Math.floor(((dy + 0.5) / th) * sprite.h)));
    const isLegs = dy > th * 0.62;

    for (let dx = 0; dx < tw; dx++) {
      const sx = Math.min(sprite.w - 1, Math.floor(((dx + 0.5) / tw) * sprite.w));
      const si = (sy * sprite.w + sx) * 4;
      if ((sprite.rgba.at(si + 3) ?? 0) === 0) continue;

      let r = sprite.rgba.at(si) ?? 0;
      let g = sprite.rgba.at(si + 1) ?? 0;
      let b = sprite.rgba.at(si + 2) ?? 0;

      if (isLegs && opts.shadeLeg && opts.shadeLeg !== 'none') {
        const relX = dx / tw;
        const hit =
          (opts.shadeLeg === 'back' && relX < 0.48) ||
          (opts.shadeLeg === 'front' && relX >= 0.48);
        if (hit) {
          r = Math.round(r * 0.7);
          g = Math.round(g * 0.7);
          b = Math.round(b * 0.74);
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

const idleStrip = extractStrip('tmp/giga-courier.jpeg');
const punchStrip = extractStrip('tmp/giga-punches.jpeg');
const runStrip = extractStrip('tmp/giga-run.jpeg');
const walkStrip = extractStrip('tmp/giga-walk.jpeg');
const jumpStrip = extractStrip('tmp/giga-jump.jpeg');

const sIdle0 = idleStrip.at(0)!;
const sIdle1 = idleStrip.at(1) ?? sIdle0;
const pGuard = punchStrip.at(0)!;
const pJab = punchStrip.at(1)!;
const pStraight = punchStrip.at(3) ?? punchStrip.at(1)!;
const r0 = runStrip.at(0)!;
const r1 = runStrip.at(1)!;
const r2 = runStrip.at(2) ?? r0;
const r3 = runStrip.at(3) ?? r1;
const w0 = walkStrip.at(0)!;
const w1 = walkStrip.at(1)!;
const w2 = walkStrip.at(2)!;
const w3 = walkStrip.at(3)!;
const jCrouch = jumpStrip.at(0)!;
const jLeap = jumpStrip.at(1)!;
const jLand = jumpStrip.at(2) ?? jumpStrip.at(0)!;

// Берем минимально-медианную высоту кадров, чтобы в наклоне бега фигура была чуть компактнее (44px), а не мельче!
const hIdle = sIdle0.h;
const hWalk = w0.h * 0.94; // компенсация более широкого шага относительно прямой стойки
const hRun = Math.max(r0.h, r2.h) * 1.04; // в беге корпус сильно наклонен вперед -> голова чуть ниже стойки, но сама фигура крупная!
const hPunch = pGuard.h * 1.04;
const hJump = jLeap.h;

// 0: idle
stamp({ row: 0, col: 0, sprite: sIdle0, stripStandingH: hIdle });
stamp({ row: 0, col: 1, sprite: sIdle1, stripStandingH: hIdle });

// 1: walk (обычный шаг без Shift)
stamp({ row: 1, col: 0, sprite: w1, stripStandingH: hWalk, shadeLeg: 'back' });
stamp({ row: 1, col: 1, sprite: w0, stripStandingH: hWalk, shadeLeg: 'back' });
stamp({ row: 1, col: 2, sprite: w3, stripStandingH: hWalk, shadeLeg: 'front' });
stamp({ row: 1, col: 3, sprite: w2, stripStandingH: hWalk, shadeLeg: 'front' });

// 16: run (спринт с зажатым Shift)
stamp({ row: 16, col: 0, sprite: r0, stripStandingH: hRun });
stamp({ row: 16, col: 1, sprite: r1, stripStandingH: hRun, offsetY: -2 });
stamp({ row: 16, col: 2, sprite: r2, stripStandingH: hRun });
stamp({ row: 16, col: 3, sprite: r3, stripStandingH: hRun, offsetY: -2 });

// 2: talk
stamp({ row: 2, col: 0, sprite: w0, stripStandingH: hWalk });
stamp({ row: 2, col: 1, sprite: sIdle1, stripStandingH: hIdle });

// 3: jab, 4: straight, 5: lowkick, 6: swing
stamp({ row: 3, col: 0, sprite: pJab, stripStandingH: hPunch, offsetX: 1 });
stamp({ row: 4, col: 0, sprite: pStraight, stripStandingH: hPunch, offsetX: 2 });
stamp({ row: 5, col: 0, sprite: r0, stripStandingH: hRun, offsetX: 2 });
stamp({ row: 6, col: 0, sprite: pStraight, stripStandingH: hPunch, offsetX: 3 });

// 7: jump, 8: jumpkick
stamp({ row: 7, col: 0, sprite: r1, stripStandingH: hRun, offsetY: -3 });
stamp({ row: 8, col: 0, sprite: jLeap, stripStandingH: hJump, offsetX: 2, offsetY: -2 });

// 9: hurt, 10: dodge, 11: dead
stamp({ row: 9, col: 0, sprite: jLand, stripStandingH: hJump, offsetX: -2 });
stamp({ row: 10, col: 0, sprite: jCrouch, stripStandingH: hJump });
stamp({ row: 11, col: 0, sprite: jLand, stripStandingH: hJump, rotate90: true });

// 12: telegraph, 13: attack, 14: hitstun, 15: knockdown
stamp({ row: 12, col: 0, sprite: pGuard, stripStandingH: hPunch });
stamp({ row: 13, col: 0, sprite: pStraight, stripStandingH: hPunch, offsetX: 2 });
stamp({ row: 14, col: 0, sprite: jLand, stripStandingH: hJump, offsetX: -2 });
stamp({ row: 15, col: 0, sprite: r1, stripStandingH: hRun, rotate90: true });

writeFileSync(OUT_PATH, PNG.sync.write(sheet));
console.log(
  `Готово (режим движения: ${USE_RUN_FOR_MOVE ? 'RUN' : 'WALK'})! Высоты в px: idle=${sIdle0.h}, walk=[${w0.h},${w1.h},${w2.h},${w3.h}], run=[${r0.h},${r1.h},${r2.h},${r3.h}]`,
);

