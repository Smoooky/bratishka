/**
 * Генератор Hi-Bit спрайт-листа Курьера — `public/assets/sprites/courier.png`.
 *
 * Чистый Node, без сторонних пакетов: пиксельный буфер (сетка 1 px),
 * собственный «векторный» растеризатор (выпуклые четырёхугольники и
 * капсулы) и общий PNG-энкодер `scripts/lib/png.ts`.
 *
 * Раскладка 1-в-1 с `src/gfx/sprites/sheets.ts`:
 *   кадр 64×96, ступни в (col*64 + 32, row*96 + 88), атлас 256×1536.
 * В мире лист рисуется со `scale: 0.5`, поэтому 1 px буфера = 0.5 px мира —
 * ровно та сетка, в которой рисовал базовый `drawRig`. Поэтому рост (~54–58 px
 * мира) и досягаемость ударов совпадают с процедурным ригом.
 *
 * Скелет и оффсеты частей берутся из `poseFrame()`, так что все 16 строк
 * `POSE_ROWS` геометрически идентичны `drawRig`, меняется только арт.
 *
 * Запуск:
 *   npx tsx scripts/build-courier-sheet.ts
 *   npx tsx scripts/build-courier-sheet.ts --out tmp/courier_preview.png
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { encodePng } from './lib/png';
import { poseFrame, type PartPose, type PoseName } from '../src/gfx/sprites/rig';

// ─── Геометрия листа (синхронно с sheets.ts) ────────────────────────────────

const FRAME_W = 64;
const FRAME_H = 96;
const ANCHOR_X = 32;
const ANCHOR_Y = 88;
const ATLAS_W = 256;
const ATLAS_H = 1536;
const COLS = ATLAS_W / FRAME_W;
const ROWS = ATLAS_H / FRAME_H;

/** Порядок строк атласа — совпадает с `POSE_ROWS` в sheets.ts. */
const POSE_ROWS: readonly PoseName[] = [
  'idle',
  'walk',
  'talk',
  'jab',
  'straight',
  'lowkick',
  'swing',
  'jump',
  'jumpkick',
  'hurt',
  'dodge',
  'dead',
  'telegraph',
  'attack',
  'hitstun',
  'knockdown',
];

function framesFor(pose: PoseName): number {
  return pose === 'walk' ? 4 : pose === 'idle' || pose === 'talk' ? 2 : 1;
}

/** Фаза кадра — как в `bake-rig.ts`: одиночные позы 0.25, циклы равномерно. */
function phaseFor(pose: PoseName, frame: number): number {
  const frames = framesFor(pose);
  return frames > 1 ? frame / frames : 0.25;
}

/** Боевые позы: сдвинутая бровь, напряжённый взгляд. */
const WAR_FACES: ReadonlySet<PoseName> = new Set<PoseName>([
  'jab',
  'straight',
  'lowkick',
  'swing',
  'jumpkick',
  'telegraph',
  'attack',
]);

// ─── Палитра (3–4 тона на материал) ────────────────────────────────────────

const OUTLINE = '#080b12';

const COAT = { base: '#1b2740', dark: '#0e1526', deep: '#0a0f1b', light: '#2d3e63', hilite: '#486090' };
const BOX = { base: '#ff7b00', shade: '#b84d00', light: '#ffa23a', strip: '#eef4fa' };
const SKIN = { base: '#c8a06a', light: '#e2bd87', shade: '#9c7448', blush: '#c4645a', frost: '#f0d9b4' };
const PANTS = { base: '#1a2133', dark: '#0e1320', light: '#28324c' };
const SHOE = { base: '#232c40', dark: '#141a27', light: '#39445e', sole: '#c9d3dd', soleShade: '#8e9bab' };
const TRIM = '#dfe6e9';
const TRIM_DIM = '#9fb0bd';
const EYE = '#0a0c12';
const STRAP = '#121a2c';

// ─── Пиксельный буфер ──────────────────────────────────────────────────────

type Pt = readonly [number, number];
type _O = (v: number) => number;
type RGB = [number, number, number];

const rgbCache = new Map<string, RGB>();
function rgbOf(css: string): RGB {
  let c = rgbCache.get(css);
  if (!c) {
    const h = css.replace('#', '');
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    rgbCache.set(css, c);
  }
  return c;
}

class Frame {
  readonly w = FRAME_W;
  readonly h = FRAME_H;
  readonly cells = new Int16Array(FRAME_W * FRAME_H).fill(-1);
  readonly paint: string[] = [];
  readonly direct: (string | null)[] = new Array(FRAME_W * FRAME_H).fill(null);

  constructor(
    readonly ox = 0,
    readonly oy = 0,
  ) {}

  private at(x: number, y: number): number {
    const lx = x - this.ox;
    const ly = y - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return -1;
    return ly * this.w + lx;
  }

  /** Материал (образует силуэт и контур). */
  mat(x: number, y: number, color: string): void {
    const i = this.at(x, y);
    if (i < 0) return;
    this.cells[i] = this.paint.length;
    this.paint.push(color);
  }

  /** Прямой цвет (попадает внутрь силуэта, но не тянет его наружу). */
  ink(x: number, y: number, color: string): void {
    const i = this.at(x, y);
    if (i >= 0) this.direct[i] = color;
  }

  matAt(x: number, y: number): string | null {
    const i = this.at(x, y);
    return i >= 0 && this.cells[i] >= 0 ? this.paint[this.cells[i]] : null;
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    for (let py = Math.round(y); py < Math.round(y + h); py++) {
      for (let px = Math.round(x); px < Math.round(x + w); px++) this.mat(px, py, color);
    }
  }

  /** Выпуклый четырёхугольник (ткань торса под наклоном). */
  quad(pts: readonly Pt[], color: string): void {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (a[1] === b[1]) continue;
        const t = (y + 0.5 - a[1]) / (b[1] - a[1]);
        if (t >= 0 && t <= 1) xs.push(a[0] + (b[0] - a[0]) * t);
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.mat(x, y, color);
      }
    }
  }

  /** Капсула (конечность, ремень, шнурок). */
  limb(x0: number, y0: number, x1: number, y1: number, r: number, color: string): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + dx * t;
      const cy = y0 + dy * t;
      const rr = Math.max(0.5, r);
      for (let py = Math.floor(cy - rr); py <= Math.ceil(cy + rr); py++) {
        for (let px = Math.floor(cx - rr); px <= Math.ceil(cx + rr); px++) {
          if ((px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2 <= rr * rr + 0.15) this.mat(px, py, color);
        }
      }
    }
  }

  private solid(): Uint8Array {
    const m = new Uint8Array(this.w * this.h);
    for (let i = 0; i < m.length; i++) m[i] = this.cells[i] >= 0 || this.direct[i] !== null ? 1 : 0;
    return m;
  }

  /** Финальная RGBA-картинка кадра: шейдинг по материалу + 1px контур. */
  compose(): Uint8ClampedArray {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    const solid = this.solid();
    const o = rgbOf(OUTLINE);
    const s = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < this.w && y < this.h && solid[y * this.w + x] === 1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        const i4 = i * 4;
        const dir = this.direct[i];
        if (this.cells[i] < 0 && dir === null) {
          const touch = s(x + 1, y) || s(x - 1, y) || s(x, y - 1) || s(x, y + 1);
          if (!touch) continue;
          out[i4] = o[0];
          out[i4 + 1] = o[1];
          out[i4 + 2] = o[2];
          out[i4 + 3] = 255;
          continue;
        }
        const base = rgbOf(dir ?? this.paint[this.cells[i]]);
        // объём: верхняя кромка светлее, нижняя темнее (свет сверху)
        let k = 0;
        for (let d = 1; d <= 2; d++) {
          if (!s(x, y - d)) k += 0.1;
          if (!s(x, y + d)) k -= 0.1;
        }
        const c: RGB =
          k > 0
            ? [base[0] + (255 - base[0]) * k, base[1] + (255 - base[1]) * k, base[2] + (255 - base[2]) * k]
            : [base[0] * (1 + k), base[1] * (1 + k), base[2] * (1 + k)];
        out[i4] = Math.round(Math.max(0, Math.min(255, c[0])));
        out[i4 + 1] = Math.round(Math.max(0, Math.min(255, c[1])));
        out[i4 + 2] = Math.round(Math.max(0, Math.min(255, c[2])));
        out[i4 + 3] = 255;
      }
    }
    return out;
  }
}

// ─── Голова ────────────────────────────────────────────────────────────────

/**
 * Капюшон + лицо. Origin — центр головы сверху, как у `drawHead`
 * (лицо x∓3, y..y+5; капюшон x∓4, y−2..y+3). Смотрит вправо.
 */
function drawHead(f: Frame, x: number, y: number, war: boolean, breath: number): void {
  // капюшон: объёмная «раковина» сзади и сверху
  f.limb(x - 2, y - 3, x - 1, y + 1, 3.4, COAT.base); // задняя толща
  f.rect(x - 4, y - 2, 8, 4, COAT.base);
  f.rect(x - 4, y + 2, 4, 3, COAT.base);
  // верхняя грань капюшона — холодный блик
  for (let i = -3; i <= 2; i++) f.mat(x + i, y - 3, COAT.light);
  for (let i = -3; i <= -1; i++) f.mat(x + i, y - 2, COAT.hilite);
  f.mat(x + 3, y - 2, COAT.light);
  f.mat(x + 3, y - 1, COAT.light);
  // тень глубины капюшона вокруг лица
  f.rect(x - 4, y - 1, 1, 4, COAT.dark);
  f.rect(x - 3, y + 3, 6, 1, COAT.dark);
  f.mat(x - 4, y - 1, COAT.hilite);
  // прострочка/валик по краю капюшона
  f.mat(x - 4, y + 1, COAT.deep);
  f.mat(x - 3, y + 4, COAT.deep);

  // лицо: читаемый профиль-три-четверти, смотрит вправо
  const face = SKIN.base;
  f.rect(x - 2, y + (breath > 0.5 ? 1 : 0), 4, 4, face); // основной овал
  f.mat(x + 2, y + 1 + (breath > 0.5 ? 1 : 0), SKIN.light); // щека-скула к свету
  f.mat(x + 2, y + 2 + (breath > 0.5 ? 1 : 0), SKIN.light);
  f.mat(x + 1, y + 3, SKIN.shade); // тень под подбородком
  f.mat(x - 2, y + 3, SKIN.shade);
  f.mat(x - 1, y + 3, SKIN.shade);
  f.mat(x + 2, y + 3, SKIN.blush); // морозный румянец
  f.mat(x - 2, y + 2, SKIN.blush);
  // кончик носа — выступ вперёд
  f.mat(x + 3, y + 2, SKIN.light);
  f.mat(x + 3, y + 1, SKIN.base);

  // тень над глазами (капюшон отбрасывает)
  for (let i = -2; i <= 1; i++) f.ink(x + i, y + 1, '#6b5236');
  // взгляд: ближний глаз + дальний, сдвинутая бровь в боевых позах
  f.ink(x + 1, y + 1, EYE);
  f.ink(x + 1, y + 2, EYE);
  f.ink(x - 1, y + 1, EYE);
  if (war) {
    f.ink(x - 2, y, '#6b5236');
    f.ink(x - 1, y, EYE);
    f.ink(x, y, EYE);
    f.ink(x + 1, y, EYE);
    f.ink(x + 2, y, SKIN.shade);
  } else {
    f.ink(x + 1, y + 1, '#ffffff'); // блик в зрачке
    f.ink(x - 1, y + 1, SKIN.shade);
  }
  // рот — короткая линия
  f.ink(x + 1, y + 3, '#7a4a3a');
  // завязки капюшона
  f.mat(x - 3, y + 4, TRIM);
  f.mat(x - 3, y + 5, TRIM_DIM);
}

// ─── Торс, пуховик и термокороб ────────────────────────────────────────────

/**
 * Торс пуховика с горизонтальной простёжкой. Origin — центр верха торса,
 * как у `drawTorso` (x−4..x+3, y..y+11). Короб — на спине (x−8..x−5).
 */
function drawTorso(f: Frame, x: number, y: number, lean: number): void {
  const x0 = x - 4;
  const x1 = x + 3;
  const y0 = y;
  const y1 = y + 11;

  // короб за спиной рисуется первым (дальний слой): x−8..x−5, как в drawTorso
  drawThermoBox(f, x - 8, y + 1);

  // основная масса куртки — полоса чуть наклонена вперёд (lean)
  f.quad(
    [
      [x0, y0],
      [x1, y0],
      [x1 + lean * 0.3, y1],
      [x0 + lean * 0.3, y1],
    ],
    COAT.base,
  );
  // плечи — холодный блик
  for (let px = x0; px <= x1; px++) {
    f.mat(px, y0, COAT.hilite);
    if (px <= x + 1) f.mat(px, y0 + 1, COAT.light);
  }
  // боковая тень со спины
  for (let py = y0; py < y1; py++) {
    f.mat(x0, py, COAT.dark);
    f.mat(x0, py, COAT.dark);
  }
  // глубокая тень под капюшоном на груди
  f.mat(x + 2, y0 + 1, COAT.light);
  f.mat(x + 3, y0 + 2, COAT.dark);

  // горизонтальная простёжка: швы-валики с бликом сверху
  const seams = [3, 6, 9];
  for (const sy of seams) {
    for (let px = x0 + 1; px <= x1; px++) {
      f.mat(px, y0 + sy, COAT.light); // верх валика
      f.mat(px, y0 + sy + 1, COAT.deep); // тень под валиком
    }
  }
  // светлая молния по центру
  f.mat(x + 1, y0 + 1, TRIM);
  for (let py = y0 + 2; py < y1 - 1; py++) f.mat(x + 1, py, py % 2 ? TRIM : TRIM_DIM);
  f.mat(x + 1, y0, COAT.light);
  // завязки/шнурок у ворота
  f.limb(x, y0 + 1, x - 1, y0 + 4, 0.6, TRIM);
  f.mat(x - 1, y0 + 4, TRIM_DIM);
  // пояс куртки
  for (let px = x0; px <= x1; px++) f.mat(px, y1 - 1, COAT.deep);
  f.mat(x + 1, y1 - 1, TRIM_DIM);

  // лямка через плечо (от короба по диагонали к поясу спереди)
  for (let i = 0; i < 9; i++) f.mat(x - 3 + i * 0.55, y0 + i * 0.9, STRAP);
  f.mat(x - 3, y0, '#2b3550'); // пряжка
  f.mat(x + 1, y0 + 6, '#2b3550');
}

/** Фирменный оранжевый термокороб за спиной. */
function drawThermoBox(f: Frame, bx: number, by: number): void {
  // bx, by — левый верх короба относительно origin (по спине)
  const w = 4;
  const h = 7;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let c: string = BOX.base;
      if (px === w - 1) c = BOX.shade; // дальняя кромка в тени
      if (py === h - 1) c = BOX.shade; // низ в тени
      if (py === 0) c = BOX.light; // верхняя светлая грань
      f.mat(bx + px, by + 1 + py, c);
    }
  }
  // серебристо-белая светоотражающая полоса
  for (let px = 0; px < w - 1; px++) f.mat(bx + px, by + 3, BOX.strip);
  // тёмный клапан сверху и блик на углу
  for (let px = 0; px < w; px++) f.mat(bx + px, by, BOX.shade);
  f.mat(bx, by + 1, BOX.light);
  f.mat(bx, by + 2, BOX.light);
}

// ─── Руки ──────────────────────────────────────────────────────────────────

/**
 * Рука. Как у `drawArm`: origin — плечо (x, y), поза `PartPose`.
 * ext > 0.5 — вытянутый удар вперёд (кулак), иначе висящая рука с кистью.
 * `back` — дальняя рука: темнее на тон, рисовать её первой.
 */
function drawArm(f: Frame, x: number, y: number, pose: PartPose, back: boolean): void {
  const ext = pose.ext ?? 0;
  const sleeve = back ? COAT.dark : COAT.base;
  const sleeveLight = back ? COAT.base : COAT.light;
  const cuff = back ? TRIM_DIM : TRIM;
  const hand = back ? SKIN.shade : SKIN.base;
  const ox = x + pose.dx;
  const oy = y + pose.dy;

  if (ext > 0.5) {
    // горизонтальный удар: рукав-капсула, манжета, кулак
    const len = 2.5 + ext;
    f.limb(ox + 0.5, oy + 1, ox + len, oy + 0.7, 1.6, sleeve);
    for (let i = 1; i <= len; i++) f.mat(Math.round(ox + i), oy - 1, sleeveLight); // верхний блик рукава
    // валик простёжки на рукаве
    f.mat(Math.round(ox + len * 0.55), oy + 2, COAT.deep);
    f.mat(Math.round(ox + len * 0.55) + 1, oy + 2, COAT.deep);
    // манжета
    f.mat(Math.round(ox + len), oy, cuff);
    f.mat(Math.round(ox + len), oy + 1, cuff);
    // кулак с костяшками
    const kx = Math.round(ox + len + 1.5);
    for (let py = oy - 1; py <= oy + 2; py++) {
      for (let px = kx; px <= kx + 2; px++) f.mat(px, py, hand);
    }
    f.mat(kx + 2, oy - 1, back ? SKIN.shade : SKIN.light); // костяшка к свету
    f.mat(kx + 2, oy, back ? SKIN.shade : SKIN.light);
    f.mat(kx, oy + 2, SKIN.shade); // тень под кулаком
    // перчатка-митенка: тёмная полоса у запястья
    f.mat(kx - 1, oy + 2, PANTS.dark);
  } else {
    // висящая рука: плечо → предплечье → кисть
    const sway = pose.dx * 0.5;
    f.limb(ox + 1, oy, ox + 1 + sway, oy + 5, 1.6, sleeve);
    for (let py = 1; py <= 5; py++) f.mat(Math.round(ox + 1), oy + py, sleeveLight);
    f.mat(Math.round(ox), oy + 3, COAT.deep); // прострочка
    // манжета
    for (let px = -1; px <= 2; px++) f.mat(ox + px, oy + 5, cuff);
    // кисть в варежке/кулаке
    f.rect(ox, oy + 6, 2, 2, hand);
    f.mat(ox + 1, oy + 6, back ? SKIN.shade : SKIN.light);
    f.mat(ox, oy + 7, SKIN.shade);
  }
}

// ─── Ноги и кроссовки ──────────────────────────────────────────────────────

/**
 * Нога. Как у `drawLeg`: origin — бедро (x, y), ступня на y+7..y+8.
 * lift > 0.5 — выброс вперёд (лоу-кик/прыжок) с подошвой вперёд.
 */
function drawLeg(f: Frame, x: number, y: number, pose: PartPose, back: boolean): void {
  const lift = pose.lift ?? 0;
  const pants = back ? PANTS.dark : PANTS.base;
  const pantsLight = back ? PANTS.base : PANTS.light;

  if (lift > 0.5) {
    // вытянутая нога: бедро идёт вперёд-вверх, кроссовок — мишень удара
    const tx = x + pose.dx;
    const ty = y + 6 - lift;
    f.limb(tx + 0.5, y + 1, tx + 1.5 + lift * 0.6, ty + 0.5, 2.0, pants);
    for (let i = 0; i <= lift; i++) f.mat(Math.round(tx + 1 + i * 0.6), ty - 2, pantsLight);
    // складки на колене
    f.mat(Math.round(tx + 2), y + 3, PANTS.dark);
    f.mat(Math.round(tx + 3), y + 3, PANTS.dark);
    // кроссовок: подошва вперёд
    const sx = Math.round(tx + 2 + lift * 0.4);
    const sy = Math.round(ty);
    for (let px = sx; px <= sx + 4; px++) {
      for (let py = sy - 1; py <= sy + 2; py++) f.mat(px, py, SHOE.base);
    }
    for (let px = sx + 1; px <= sx + 4; px++) f.mat(px, sy + 2, SHOE.sole); // подошва внизу
    f.mat(sx + 4, sy - 1, SHOE.light);
    f.mat(sx + 1, sy - 2, SHOE.base); // подъём
    f.mat(sx + 4, sy + 1, SHOE.sole); // нос подошвы
    f.mat(sx + 4, sy, SHOE.light);
    f.mat(sx, sy + 1, SHOE.dark); // пятка
  } else {
    // стоящая нога: 3 px ширины, ступня вперёд по ходу взгляда
    const lx = x + pose.dx;
    const ly = y + pose.dy;
    for (let py = 0; py < 7; py++) {
      f.mat(lx, ly + py, pants);
      f.mat(lx + 1, ly + py, pants);
      f.mat(lx + 2, ly + py, back ? PANTS.dark : PANTS.base);
    }
    // блик по передней кромке и складки у колена
    for (let py = 1; py < 7; py++) f.mat(lx + 1, ly + py, pantsLight);
    f.mat(lx + 2, ly + 3, PANTS.dark); // складка у колена
    f.mat(lx + 2, ly + 4, PANTS.dark);
    f.mat(lx, ly + 5, PANTS.light);

    // кроссовок: объёмный, сбоку
    const bx = lx + (pose.dy > 0 ? 1 : 0);
    const by = ly + 7;
    for (let px = 0; px < 4; px++) {
      f.mat(bx + px, by, SHOE.base);
      f.mat(bx + px, by + 1, SHOE.sole); // светлая подошва
    }
    f.mat(bx + 3, by, SHOE.light); // нос
    f.mat(bx, by, SHOE.dark); // пятка
    // шнурки
    f.mat(bx + 1, by, SHOE.light);
    f.mat(bx + 2, by, SHOE.light);
    f.mat(bx + 1, by + 1, SHOE.soleShade);
  }
}

// ─── Лежачие позы ──────────────────────────────────────────────────────────

/** dead / knockdown: силуэт горизонтально, контур отдельно. */
function drawProne(f: Frame, ox: number, oy: number): void {
  const X: _O = (v: number): number => ox + v;
  const Y: _O = (v: number): number => oy + v;
  const R = (lx: number, ly: number, w: number, h: number, c: string): void => {
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) f.mat(X(lx + px), Y(ly + py), c);
  };
  const P = (lx: number, ly: number, c: string): void => f.mat(X(lx), Y(ly), c);
  // ноги и кросcовок (дальний слой)
  R(-12, -3, 3, 2, PANTS.base);
  P(-12, -2, PANTS.dark);
  R(-14, -3, 2, 2, SHOE.base);
  P(-14, -2, SHOE.sole);
  // короб на боку под телом
  R(-6, -6, 4, 2, BOX.base);
  P(-6, -6, BOX.light);
  P(-3, -6, BOX.shade);
  P(-5, -6, BOX.strip);
  // торс
  R(-9, -3, 7, 3, COAT.base);
  R(-9, -1, 6, 1, COAT.dark);
  for (let px = -8; px <= -3; px++) P(px, -3, COAT.light);
  for (let px = -9; px <= -3; px += 2) P(px, -2, COAT.deep);
  // дальняя рука под телом
  R(-2, -2, 4, 1, COAT.dark);
  P(1, -2, SKIN.shade);
  // голова в капюшоне сбоку
  R(2, -4, 4, 4, SKIN.base);
  R(0, -5, 3, 2, COAT.base);
  P(0, -4, COAT.hilite);
  P(1, -5, COAT.light);
  P(4, -1, SKIN.blush);
  P(3, -1, SKIN.shade);
  f.ink(X(5), Y(-3), EYE);
  f.ink(X(4), Y(-3), EYE);
  P(6, -2, SKIN.light);
  // ближняя рука на земле
  R(2, 0, 4, 1, COAT.base);
  P(5, 0, SKIN.base);
}

// ─── Сборка кадра по позе ──────────────────────────────────────────────────

/** Фаза дыхания/покачивания — плавный синус от phase. */
function swing(phase: number): number {
  return Math.sin(phase * Math.PI * 2);
}

/** Отрисовать одного курьера в кадр 64×96 (ступни в ANCHOR). */
function drawCourier(f: Frame, pose: PoseName, phase: number): void {
  const pf = poseFrame(pose, phase);
  const s = swing(phase);
  const war = WAR_FACES.has(pose);
  // дыхание: на idle корпус подымается на 0.4 px
  const breath = pose === 'idle' ? 0.5 + s * 0.5 : 0;

  // ступни в ANCHOR: локальные «нулевые» координаты — (ANCHOR_X, ANCHOR_Y)
  const X = (lx: number): number => ANCHOR_X + lx;
  const Y = (ly: number): number => ANCHOR_Y + ly;

  const hipY = -8;
  const torsoY = -19;
  const headY = -25;
  const lean = pf.lean;

  if (pf.prone) {
    // лежачий силуэт рисуется вокруг origin
    drawProne(f, X(0), Y(0));
    return;
  }

  // Порядок слоёв: дальняя нога → дальняя рука → торс → голова →
  // ближняя нога → ближняя рука (как в drawRig, чтобы кулак был поверх).
  drawLeg(f, X(-3 + pf.legB.dx), Y(hipY + pf.legB.dy), pf.legB, true);
  drawArm(f, X(-3 + pf.armB.dx + lean * 0.5), Y(torsoY + 2 + pf.armB.dy), pf.armB, true);
  drawTorso(f, X(Math.round(pf.torso.dx + lean * 0.5)), Y(torsoY + pf.torso.dy - breath * 0.4), lean);
  drawHead(f, X(Math.round(pf.head.dx + lean)), Y(headY + pf.head.dy - breath * 0.5), war, breath);
  drawLeg(f, X(1 + pf.legF.dx), Y(hipY + pf.legF.dy), pf.legF, false);
  drawArm(f, X(3 + pf.armF.dx + lean), Y(torsoY + 2 + pf.armF.dy), pf.armF, false);
}

// ─── Атлас ─────────────────────────────────────────────────────────────────

/** Перенос кадра 64×96 в атлас со смещением (col*64, row*96). */
function blit(dst: Uint8ClampedArray, src: Uint8ClampedArray, ox: number, oy: number): void {
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const si = (y * FRAME_W + x) * 4;
      if (src[si + 3] === 0) continue;
      const di = ((oy + y) * ATLAS_W + ox + x) * 4;
      dst[di] = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
      dst[di + 3] = src[si + 3];
    }
  }
}

function buildAtlas(): Uint8ClampedArray {
  const atlas = new Uint8ClampedArray(ATLAS_W * ATLAS_H * 4);
  POSE_ROWS.forEach((pose, row) => {
    if (row >= ROWS) return;
    const frames = Math.min(COLS, framesFor(pose));
    for (let frame = 0; frame < frames; frame++) {
      const f = new Frame();
      drawCourier(f, pose, phaseFor(pose, frame));
      blit(atlas, f.compose(), frame * FRAME_W, row * FRAME_H);
    }
  });
  return atlas;
}

// ─── CLI ───────────────────────────────────────────────────────────────────

function parseOut(argv: readonly string[]): string {
  let out = 'public/assets/sprites/courier.png';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') {
      const next = argv[++i];
      if (!next) throw new Error('--out требует путь');
      out = next;
    } else if (argv[i].startsWith('--')) throw new Error(`Неизвестный флаг: ${argv[i]}`);
  }
  return out;
}

const out = parseOut(process.argv.slice(2));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePng(buildAtlas(), ATLAS_W, ATLAS_H));
console.log(`✓ ${out} — courier, ${ATLAS_W}×${ATLAS_H} (${COLS}×${ROWS} клеток ${FRAME_W}×${FRAME_H})`);
