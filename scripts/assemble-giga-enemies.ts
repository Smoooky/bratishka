import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const SRC_PATH = process.argv.at(2) ?? 'tmp/giga-enemy.jpeg';
const OUT_DIR = 'public/assets/sprites';
const CELL_W = 64;
const CELL_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const TARGET_H = 47; // Чуть коренастее курьера (46px)

interface RawImage {
  width: number;
  height: number;
  data: Uint8Array;
}

function decodeAny(path: string): RawImage {
  const buf = readFileSync(path);
  // Проверка сигнатуры PNG (89 50 4E 47) vs JPEG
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

// 1. Деликатный хромакей: убираем яркий фон #00D800, НЕ задевая оливковую куртку хаки!
for (let y = 6; y < sh - 6; y++) {
  for (let x = 6; x < sw - 6; x++) {
    const i = (y * sw + x) * 4;
    const r = sd.at(i) ?? 0;
    const g = sd.at(i + 1) ?? 0;
    const b = sd.at(i + 2) ?? 0;
    const isBrightBg = g > 145 && g > r * 1.95 && g > b * 1.95 && r < 110 && b < 110;
    if (!isBrightBg) {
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

// Находим 3 горизонтальных ряда и по 4 фигуры в каждом ряду
const rowBands = findSegments(rowCounts, sh, 12, 50);
const grid: ExtractedCell[][] = [];

for (const rb of rowBands) {
  const colCounts = new Uint32Array(sw);
  for (let y = rb.a; y <= rb.b; y++) {
    for (let x = 0; x < sw; x++) {
      if (mask.at(y * sw + x)) colCounts[x] = (colCounts.at(x) ?? 0) + 1;
    }
  }
  const colBands = findSegments(colCounts, sw, 6, 35);
  const rowCells: ExtractedCell[] = [];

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
        // Мягкий despill только кислотно-зеленой каймы на самом внешнем контуре
        if (g > 120 && g > r * 1.65 && g > b * 1.65) {
          g = Math.max(r, b);
        }

        const di = (dy * w + dx) * 4;
        rgba[di] = r;
        rgba[di + 1] = g;
        rgba[di + 2] = b;
        rgba[di + 3] = 255;

        // Центр массы корпуса без вытянутой вперед руки/ноги
        if (dy > h * 0.22 && dy < h * 0.65 && dx < w * 0.7) {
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
const r2 = grid.at(2) ?? [];

if (r0.length < 4 || r1.length < 4 || r2.length < 4) {
  console.error(`Ошибка сетки! Найдено по рядам: [${r0.length}, ${r1.length}, ${r2.length}]`);
  process.exit(1);
}

// Единый коэффициент масштаба для ВСЕХ 12 кадров с одного холста (нулевая дельта роста!)
const refH = Math.max(r0.at(0)!.h, r0.at(1)!.h, r0.at(2)!.h);
const GLOBAL_SCALE = TARGET_H / refH;

interface ColorPreset {
  id: string;
  /** Матрица перекраски оливковой куртки [rMul, gMul, bMul] от яркости luma */
  jacketTint?: [number, number, number];
  /** Матрица перекраски синих штанов */
  pantsTint?: [number, number, number];
}

// 7 уникальных образов врагов из одного спрайт-листа с сохранением складок и объема!
const PRESETS: ColorPreset[] = [
  { id: 'enemy_gopnik' }, // Оригинальный оливковый бомбер хаки + синие джинсы
  { id: 'enemy_drunk', jacketTint: [1.35, 0.62, 0.55], pantsTint: [0.85, 0.85, 0.78] }, // Выцветшая бордово-коричневая куртка + серые треники
  { id: 'enemy_pickpocket', jacketTint: [0.55, 0.62, 0.75], pantsTint: [0.5, 0.52, 0.58] }, // Темно-сине-серый неприметный пуховик
  { id: 'enemy_collector', jacketTint: [1.55, 0.42, 0.42], pantsTint: [0.45, 0.45, 0.5] }, // Дерзкий темно-красный бомбер + черные штаны
  { id: 'enemy_pps', jacketTint: [0.52, 0.72, 1.35], pantsTint: [0.48, 0.62, 1.15] }, // Сине-серая зимняя форма ППС
  { id: 'enemy_club_guard', jacketTint: [0.42, 0.44, 0.5], pantsTint: [0.38, 0.4, 0.45] }, // Чёрный строгий бомбер секьюрити
  { id: 'enemy_brigadier', jacketTint: [1.25, 0.95, 0.58], pantsTint: [0.45, 0.48, 0.55] }, // Коричневая кожанка / дубленка бригадира
];

function applyPalette(r: number, g: number, b: number, preset: ColorPreset, relY: number): [number, number, number] {
  const luma = r * 0.3 + g * 0.55 + b * 0.15;
  // Детектор оливковой куртки (зона торса: зеленый чуть выше красного, синий заметно ниже, не светлая кожа лица)
  const isOliveJacket = relY > 0.16 && relY < 0.68 && g >= r * 0.92 && b < g * 0.82 && r < 145 && luma > 22;
  if (isOliveJacket && preset.jacketTint) {
    const [mr, mg, mb] = preset.jacketTint;
    return [
      Math.min(255, Math.round(luma * mr)),
      Math.min(255, Math.round(luma * mg)),
      Math.min(255, Math.round(luma * mb)),
    ];
  }
  // Детектор синих джинсов (зона ног: синий доминирует над красным и зеленым)
  const isBluePants = relY > 0.52 && b > r * 1.15 && b > g * 1.08 && luma > 20;
  if (isBluePants && preset.pantsTint) {
    const [mr, mg, mb] = preset.pantsTint;
    return [
      Math.min(255, Math.round(luma * mr)),
      Math.min(255, Math.round(luma * mg)),
      Math.min(255, Math.round(luma * mb)),
    ];
  }
  return [r, g, b];
}

for (const preset of PRESETS) {
  const sheet = new PNG({ width: CELL_W * 4, height: CELL_H * 17 });

  const stamp = (
    row: number,
    col: number,
    cell: ExtractedCell,
    opts: { offsetX?: number; offsetY?: number; shadeLeg?: 'back' | 'front'; rotate90?: boolean } = {},
  ): void => {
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

          const [cr, cg, cb] = applyPalette(
            cell.rgba.at(si) ?? 0,
            cell.rgba.at(si + 1) ?? 0,
            cell.rgba.at(si + 2) ?? 0,
            preset,
            sy / cell.h,
          );
          const tx = ox + startX + dx;
          const ty = oy + ANCHOR_Y - Math.floor(dy * 0.65) - 2;
          if (tx < ox || tx >= ox + CELL_W || ty < oy || ty >= oy + CELL_H) continue;

          const di = (ty * sheet.width + tx) * 4;
          sheet.data[di] = cr;
          sheet.data[di + 1] = cg;
          sheet.data[di + 2] = cb;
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
        const si = (sy * cell.w + sx) * 4;
        if ((cell.rgba.at(si + 3) ?? 0) === 0) continue;

        let [cr, cg, cb] = applyPalette(
          cell.rgba.at(si) ?? 0,
          cell.rgba.at(si + 1) ?? 0,
          cell.rgba.at(si + 2) ?? 0,
          preset,
          relY,
        );

        if (relY > 0.62 && opts.shadeLeg) {
          const relX = dx / tw;
          const hit = (opts.shadeLeg === 'back' && relX < 0.48) || (opts.shadeLeg === 'front' && relX >= 0.48);
          if (hit) {
            cr = Math.round(cr * 0.72);
            cg = Math.round(cg * 0.72);
            cb = Math.round(cb * 0.76);
          }
        }

        const tx = ox + startX + dx;
        const ty = oy + startY + dy;
        if (tx < ox || tx >= ox + CELL_W || ty < oy || ty >= oy + CELL_H) continue;

        const di = (ty * sheet.width + tx) * 4;
        sheet.data[di] = cr;
        sheet.data[di + 1] = cg;
	sheet.data[di + 2] = cb;
	sheet.data[di + 3] = 255;
	}
	}
	};
	const cIdle = r0.at(0)!;
	const cWalk1 = r0.at(1)!;
	const cWalk2 = r0.at(2)!;
	const cWalk3 = r0.at(3)!;
	const cTelegraph = r1.at(0)!;
	const cStraight = r1.at(1)!;
	const cHook = r1.at(2)!;
	const cKick = r1.at(3)!;
	const cHurtHead = r2.at(0)!;
	const cHurtGut = r2.at(1)!;
	const cCrouch = r2.at(2)!;
	const cStagger = r2.at(3)!;
	// 0: idle (стойка 0 + настороженная стойка 3 из нижнего ряда!)
	stamp(0, 0, cIdle);
	stamp(0, 1, cStagger);
	// 1: walk (4 фазы с чередованием тени ног)
	stamp(1, 0, cWalk2, { shadeLeg: 'back' });
	stamp(1, 1, cWalk1, { shadeLeg: 'back' });
	stamp(1, 2, cWalk3, { shadeLeg: 'front' });
	stamp(1, 3, cWalk1, { shadeLeg: 'front' });
	// 2: talk
	stamp(2, 0, cIdle);
	stamp(2, 1, cWalk3);
	// 3..6: удары (jab, straight, lowkick, swing)
	stamp(3, 0, cStraight, { offsetX: 2 });
	stamp(4, 0, cStraight, { offsetX: 3 });
	stamp(5, 0, cKick, { offsetX: 3 });
	stamp(6, 0, cHook, { offsetX: 2 });
	// 7..8: jump, jumpkick
	stamp(7, 0, cCrouch, { offsetY: -4 });
	stamp(8, 0, cKick, { offsetX: 3, offsetY: -3 });
	// 9..11: hurt, dodge, dead
	stamp(9, 0, cHurtHead, { offsetX: -2 });
	stamp(10, 0, cCrouch);
	stamp(11, 0, cHurtHead, { rotate90: true });
	// 12..15: ИИ-позы врагов (telegraph, attack, hitstun, knockdown)
	stamp(12, 0, cTelegraph, { offsetX: -1 });
	stamp(13, 0, cStraight, { offsetX: 3 });
	stamp(14, 0, cHurtGut, { offsetX: -2 });
	stamp(15, 0, cHurtHead, { rotate90: true });
	// 16: run
	stamp(16, 0, cWalk2, { shadeLeg: 'back' });
	stamp(16, 1, cWalk1, { shadeLeg: 'back' });
	stamp(16, 2, cWalk3, { shadeLeg: 'front' });
	stamp(16, 3, cWalk1, { shadeLeg: 'front' });
	writeFileSync(`${OUT_DIR}/${preset.id}.png`, PNG.sync.write(sheet));
	}
	console.log(`Готово! Сгенерированы все 7 Hi-Bit атласов врагов (сетка 3x4 распознана чисто, единый рост ${TARGET_H}px).`);
