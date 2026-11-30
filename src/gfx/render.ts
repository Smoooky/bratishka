/**
 * Пиксельный рендер-слой (без внешних ассетов).
 * Всё рисуется fillRect'ами в палитре ночного города, масштаб «пикселя» = 2px.
 * Персонажи — из частей тела (src/gfx/sprites/*).
 */

import { drawCourierSprite, drawAllySprite } from './sprites/courier';
import { drawEnemySprite } from './sprites/enemies';
import { drawBossSprite } from './sprites/bosses';
import { drawCivilianSprite } from './sprites/civilians';
import type { PoseName } from './sprites/rig';
import type { CivilianKind } from '../entities/CivilianAI';
import { actPalette, isStreetAct, PARK_Y, ROAD_Y, type ActPalette } from './palette';
import { drawBackdrop, drawProp, getBackdrop, hasBackdrop, preloadBackdrop } from './backdrops';
import { drawPixText } from '../ui/pixelfont';
import type { EnemyType, BossType } from '../entities/enemyDefs';

export const C = {
  skyTop: '#060912',
  skyLow: '#141a30',
  moon: '#dfe6e9',
  farBuilding: '#0d1326',
  midBuilding: '#141c33',
  nearBuilding: '#1b2340',
  windowLit: '#ffd166',
  windowDim: '#2a3350',
  ground: '#232a3a',
  snowGround: '#d7dfe6',
  lampGlow: '#ffb84d',

  courierBody: '#1b2740',
  courierHood: '#0e1526',
  courierFace: '#05070d',
  box: '#ff7b00',
  boxEdge: '#e56b00',
  strap: '#dfe6e9',

  gopnik: '#5c2f2f',
  drunk: '#45324d',
  pickpocket: '#2c3a52',
  collector: '#3a2f2a',
  pps: '#2f3a6b',
  brigadier: '#4a3b22',
  civA: '#5a6b8a',
  civB: '#6b5a4a',

  bossCollector: '#5a3a2a',
  bossBergman: '#2a2330',
  bossDefault: '#7a4a20',
};

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, w / 2, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Поза курьера — алиас спрайтовой PoseName (совместимость main.ts). */
export type { PoseName as CourierPose } from './sprites/rig';

// Персонажи собираются из отдельных частей тела (src/gfx/sprites/*):
// голова/торс/руки/ноги + снаряжение, позы из таблицы rig.poseFrame.

export function drawCourier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  pose: import('./sprites/rig').PoseName,
  flicker: boolean,
  flash?: string,
): void {
  drawCourierSprite(ctx, x, y, facing, step, pose, flicker, flash);
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  type: string,
  x: number,
  y: number,
  facing: number,
  step: number,
  knockedDown: boolean,
  hitstun: boolean,
  telegraph = false,
  flash?: string,
  attacking = false,
  falling = false,
): void {
  drawEnemySprite(ctx, type as EnemyType, x, y, facing, step, { knockedDown, hitstun, telegraph, attacking, flash, falling });
}

export function drawCivilian(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  variant: number,
  flash?: string,
  kind: CivilianKind = 'walker',
  pose?: PoseName,
): void {
  drawCivilianSprite(ctx, x, y, facing, step, variant, flash, kind, pose);
}

export function drawAlly(ctx: CanvasRenderingContext2D, x: number, y: number, facing: number, step: number): void {
  drawAllySprite(ctx, x, y, facing, step);
}

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  type: string,
  x: number,
  y: number,
  facing: number,
  telegraph: boolean,
  flash?: string,
  phase = 1,
  attacking = false,
): void {
  drawBossSprite(ctx, type as BossType, x, y, facing, { telegraph, attacking, flash, phase });
}


const HORIZON = 108; // линия горизонта: здания и улица стыкуются здесь

/** Спрайт-достопримечательность из ActConfig.buildings (структурно совместимо с content/acts). */
export interface BuildingSprite {
  x: number;
  sprite: string;
  hasChristmasTree?: boolean;
}

/** 1×-примитив фона (масштаб канваса 320×180, как в старом layer/drawBackground; персонажи — в src/gfx/sprites/). */
function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
}

/** Повторяющийся ряд силуэтов на параллакс-слое: draw(i, screenX) рисует один экземпляр. */
function band(
  camX: number,
  factor: number,
  spacing: number,
  draw: (i: number, x: number) => void,
): void {
  const off = Math.floor(camX * factor); // целочисленный параллакс — без 1px-мерцания
  const first = Math.floor(off / spacing) - 1;
  const count = Math.ceil(320 / spacing) + 2;
  for (let i = first; i < first + count; i++) draw(i, i * spacing - off);
}

/** Текстовая вывеска (растровый шрифт, масштаб 1..2). */
function sign(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, size = 6): void {
  drawPixText(ctx, text, x, y, 'left', color, size >= 8 ? 2 : 1);
}

/** Наряженная ёлка (тёмная хвоя + тёплые/неоновые огни). */
function tree(ctx: CanvasRenderingContext2D, x: number, baseY: number, pal: ActPalette): void {
  rect(ctx, x - 1, baseY - 2, 2, 2, '#7a5a30');
  rect(ctx, x - 5, baseY - 7, 10, 3, '#16202e');
  rect(ctx, x - 4, baseY - 10, 8, 3, '#16202e');
  rect(ctx, x - 3, baseY - 13, 6, 3, '#16202e');
  rect(ctx, x - 1, baseY - 9, 1, 1, pal.warm);
  rect(ctx, x, baseY - 12, 1, 1, pal.neon);
}

/** Полосатый козырёк павильона (цвета вывески акта). */
function awning(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, pal: ActPalette): void {
  for (let i = 0; i < w; i += 4) rect(ctx, x + i, y, 4, 3, i % 8 === 0 ? pal.neon : pal.warm);
}

/**
 * Детерминированный псевдослучайный 0..1 из целого числа.
 * Стабилен между кадрами — здания/предметы не «мигают» при скролле.
 */
function hash(n: number): number {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Панелька: силуэт + окна + опциональная гирлянда. */
function panelHouse(ctx: CanvasRenderingContext2D, x: number, w: number, h: number, garland: boolean, pal: ActPalette): void {
  rect(ctx, x, HORIZON - h, w, h, pal.mid[0]);
  const cols = Math.max(2, Math.floor(w / 16));
  const rows = Math.max(4, Math.floor((h - 12) / 18));
  const winW = 11;
  const gapX = (w - 8 - cols * winW) / Math.max(1, cols - 1);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const lx = x + 4 + c * (winW + gapX);
      const ly = HORIZON - h + 6 + r * 18;
      rect(ctx, lx, ly, winW, 13, '#0a0e18');
      rect(ctx, lx + 1, ly + 1, 9, 11, hash(x * 7 + r * 13 + c) < 0.4 ? pal.windowLit : pal.windowDim);
    }
  }
  if (garland) {
    for (let r = 0; r < rows; r++) {
      rect(ctx, x + 2, HORIZON - h + 6 + r * 18, 1, 2, ((r + x) & 1) === 0 ? pal.warm : pal.neon);
    }
  }
}

/** Прорисовка одной достопримечательности по типу спрайта (ActConfig.buildings). */
function landmark(ctx: CanvasRenderingContext2D, x: number, sprite: string, hasTree: boolean, pal: ActPalette): void {
  switch (sprite) {
    case 'shop_chaikhana': {
      rect(ctx, x, HORIZON - 60, 56, 60, pal.near[0]);
      awning(ctx, x, HORIZON - 40, 56, pal);
      // витрина слева
      rect(ctx, x + 6, HORIZON - 30, 24, 18, pal.windowDim);
      rect(ctx, x + 6, HORIZON - 30, 24, 1, pal.neon);
      // вход справа — дверь с тёплым светом
      rect(ctx, x + 36, HORIZON - 22, 14, 22, '#0a0e18');
      rect(ctx, x + 37, HORIZON - 21, 12, 21, '#3a2a20');
      rect(ctx, x + 39, HORIZON - 17, 5, 6, pal.windowLit); // окошко
      rect(ctx, x + 47, HORIZON - 11, 1, 1, pal.warm); // ручка
      rect(ctx, x + 34, HORIZON - 26, 18, 3, pal.neon); // козырёк над входом
      sign(ctx, x + 6, HORIZON - 60, 'ЧАЙХАНА', pal.neon);
      if (hasTree) tree(ctx, x + 62, HORIZON, pal);
      break;
    }
    case 'shop_pawnshop': {
      rect(ctx, x, HORIZON - 62, 56, 62, pal.mid[0]);
      sign(ctx, x + 5, HORIZON - 62, 'ЛОМБАРД', pal.neon);
      // решётчатая витрина слева
      for (let wy = HORIZON - 46; wy < HORIZON - 10; wy += 10) {
        rect(ctx, x + 6, wy, 32, 6, pal.windowDim);
        for (let wx = x + 8; wx < x + 36; wx += 7) rect(ctx, wx, wy, 1, 6, pal.mid[1]);
      }
      // вход справа
      rect(ctx, x + 42, HORIZON - 24, 10, 24, '#0a0e18');
      rect(ctx, x + 43, HORIZON - 23, 8, 23, '#3a2a20');
      rect(ctx, x + 44, HORIZON - 19, 3, 4, pal.windowLit);
      rect(ctx, x + 41, HORIZON - 27, 12, 2, pal.neon); // козырёк
      if (hasTree) tree(ctx, x - 8, HORIZON, pal);
      break;
    }
    case 'panel_house': {
      panelHouse(ctx, x, 52, 116, hasTree, pal);
      break;
    }
    case 'metro_entrance': {
      rect(ctx, x, HORIZON - 40, 50, 40, pal.mid[0]);
      rect(ctx, x + 7, HORIZON - 32, 36, 32, '#05070d');
      sign(ctx, x + 18, HORIZON - 40, 'М', '#c0392b', 10);
      if (hasTree) tree(ctx, x + 56, HORIZON, pal);
      break;
    }
    default: {
      panelHouse(ctx, x, 52, 110, hasTree, pal);
    }
  }
}

// ---- Дальний слой (параллакс 0.2): нерегулярный городской силуэт ----

/** Параметры дальнего силуэта по актам: высоты и плотность огней. */
const FAR_PARAMS: Record<number, { base: number; range: number; litEvery: number }> = {
  0: { base: 34, range: 34, litEvery: 3 },
  1: { base: 38, range: 40, litEvery: 4 },
  3: { base: 24, range: 22, litEvery: 3 },
  4: { base: 58, range: 40, litEvery: 2 },
  6: { base: 46, range: 44, litEvery: 2 },
};

/** Одно дальнее здание: силуэт + крыша-деталь + редкие окна (всё из seed). */
function farBuilding(ctx: CanvasRenderingContext2D, i: number, x: number, act: number, pal: ActPalette): void {
  const p = FAR_PARAMS[act] ?? FAR_PARAMS[0];
  const r = hash(i * 13 + act * 977);
  const w = 16 + Math.floor(hash(i * 7 + 3) * 22); // 16..38 — разная ширина
  const hgt = p.base + Math.floor(r * p.range);
  const col = pal.far[Math.floor(hash(i * 5 + 11) * pal.far.length)];
  rect(ctx, x, HORIZON - hgt, w, hgt, col);

  // крыша: антенна / водонапорка / бортик — или ничего
  const roof = hash(i * 17 + 29);
  if (roof < 0.25) {
    rect(ctx, x + Math.floor(w / 2), HORIZON - hgt - 7, 1, 7, col);
    rect(ctx, x + Math.floor(w / 2) - 2, HORIZON - hgt - 7, 5, 1, col);
  } else if (roof < 0.4) {
    rect(ctx, x + 3, HORIZON - hgt - 4, 6, 4, col);
  } else if (roof < 0.6) {
    rect(ctx, x, HORIZON - hgt - 2, w, 2, col);
  }

  // редкие светящиеся окна — 2–4 шт на здание (дальний план тёмный, без сетки)
  const litCount = 2 + Math.floor(hash(i * 29 + 7) * 3);
  for (let k = 0; k < litCount; k++) {
    const wx = x + 3 + Math.floor(hash(i * 131 + k * 17) * (w - 6));
    const wy = HORIZON - hgt + 4 + Math.floor(hash(i * 71 + k * 31) * (hgt - 10));
    rect(ctx, wx, wy, 2, 3, hash(i * 13 + k) < 0.6 ? pal.windowLit : pal.windowDim);
  }
}

function skylineFar(ctx: CanvasRenderingContext2D, camX: number, act: number, pal: ActPalette): void {
  // две полосы с разным шагом — композитный нерегулярный силуэт без периодики
  band(camX, 0.2, 30, (i, x) => farBuilding(ctx, i, x, act, pal));
  band(camX, 0.16, 53, (i, x) => {
    if (hash(i * 3 + 7) < 0.45) return; // пропуски — «провалы» между кварталами
    const hgt = 20 + Math.floor(hash(i * 11 + 5) * 26);
    rect(ctx, x, HORIZON - hgt, 12 + Math.floor(hash(i * 13 + 1) * 10), hgt, pal.skyLow);
  });
}

function riverFar(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  // дальний берег: Сити — плотные башни с огнями, отражение в воде
  band(camX, 0.2, 34, (i, x) => {
    if (hash(i * 7 + 3) < 0.15) return;
    const hgt = 20 + Math.floor(hash(i * 13 + 11) * 36);
    const w = 14 + Math.floor(hash(i * 5 + 1) * 16);
    rect(ctx, x, 70 - hgt, w, hgt, pal.far[i % pal.far.length]);
    for (let ly = 70 - hgt + 3; ly < 66; ly += 5) {
      for (let lx = x + 2; lx < x + w - 2; lx += 5) {
        if (hash(i * 41 + ly * 3 + lx) < 0.28) rect(ctx, lx, ly, 2, 2, pal.windowLit);
      }
    }
    // отражение башни в воде — тусклый столбик под ней
    rect(ctx, x + 2, 72, Math.max(3, w - 6), 3 + Math.floor(hgt * 0.2), 'rgba(20,28,52,0.6)');
  });
}

function metroFar(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  band(camX, 0.2, 40, (i, x) => {
    const w = 10 + Math.floor(hash(i * 7 + 1) * 6);
    rect(ctx, x, 32, w, HORIZON - 32, i % 2 === 0 ? pal.far[0] : pal.far[1]);
    rect(ctx, x, 32, w, 3, pal.windowDim);
  });
}

function drawFar(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  const pal = actPalette(act);
  if (act === 2) return metroFar(ctx, camX, pal);
  if (act === 5) return riverFar(ctx, camX, pal);
  if (act === 0 || act === 1) {
    // Бутово: вместо процедурных коробок — Hi-Bit панорама act1_skyline
    // (в среде без Image/до загрузки — тихий fallback на процедурный силуэт).
    if (!hasBackdrop('act1_skyline')) preloadBackdrop('act1_skyline');
    // Крупные панельки (≈1329×225 при 0.5 → ≈665×112): верх у Y≈22,
    // нижний край заходит за тротуар (WALK_MIN_Y + 18) — без чёрной пустоты за домами
    const drawn = drawBackdrop(ctx, 'act1_skyline', {
      camX,
      factor: 0.12,
      bottomY: WALK_MIN_Y + 18,
      scale: 0.5,
      filter: 'brightness(0.6) saturate(0.85)',
    });
    if (drawn) {
      // тонкая полоска ночной дымки у нижнего края панорамы
      rect(ctx, 0, WALK_MIN_Y + 14, 320, 4, 'rgba(90,115,155,0.14)');
      return;
    }
    if (!drawn) return skylineFar(ctx, camX, act, pal);
  }
  return skylineFar(ctx, camX, act, pal);
}

// ---- Средний слой (параллакс 0.55): вариативная застройка ----

function cozyMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  // акт 0: жилые кварталы — разная ширина/высота, подъезды, арки, гирлянды
  band(camX, 0.55, 66, (i, x) => {
    const w = 40 + Math.floor(hash(i * 7 + 1) * 18);
    const hgt = 50 + Math.floor(hash(i * 13 + 5) * 34);
    rect(ctx, x, HORIZON - hgt, w, hgt, pal.mid[i % pal.mid.length]);
    const cols = 2 + Math.floor(hash(i * 3 + 2) * 3);
    const rows = Math.max(3, Math.floor((hgt - 14) / 12));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wx = x + 5 + c * ((w - 10) / cols);
        const wy = HORIZON - hgt + 6 + r * 12;
        const lit = hash(i * 211 + c * 17 + r * 31);
        rect(ctx, wx, wy, 4, 5, lit < 0.45 ? pal.windowLit : pal.windowDim);
      }
    }
    const feat = hash(i * 19 + 7);
    if (feat < 0.25) {
      rect(ctx, x + Math.floor(w / 2) - 5, HORIZON - 14, 10, 14, '#05070d'); // арка
      rect(ctx, x + Math.floor(w / 2) - 5, HORIZON - 14, 10, 1, pal.near[0]);
    } else if (feat < 0.45) {
      rect(ctx, x + 4, HORIZON - 10, 6, 10, '#0a0e18'); // подъезд
      rect(ctx, x + 5, HORIZON - 8, 2, 2, pal.warm); // лампочка подъезда
    }
    if (hash(i * 23 + 3) < 0.3) rect(ctx, x + w - 8, HORIZON - hgt - 3, 4, 3, pal.near[1]); // тарелка
    // фасадный декор: кондиционер / водосточка / балконный ряд
    const deco = hash(i * 53 + 3);
    if (deco < 0.3) {
      rect(ctx, x + w - 7, HORIZON - hgt + 6, 4, 3, pal.groundBottom); // кондиционер
      rect(ctx, x + w - 7, HORIZON - hgt + 6, 4, 1, '#8fa0b4');
    } else if (deco < 0.55) {
      rect(ctx, x + 2, HORIZON - hgt + 4, 1, hgt - 6, pal.groundBottom); // водосточка
    } else if (deco < 0.7) {
      const by = HORIZON - hgt + 6 + rows * 12 - 1;
      rect(ctx, x + 8, by, 12, 1, pal.near[1]); // балконная решётка
      rect(ctx, x + 8, by + 1, 1, 2, pal.near[1]);
      rect(ctx, x + 19, by + 1, 1, 2, pal.near[1]);
    }
    if (i % 2 === 0) {
      for (let gy = HORIZON - hgt + 4; gy < HORIZON - 8; gy += 12) {
        rect(ctx, x + 1, gy, 1, 2, (gy & 8) === 0 ? pal.warm : pal.neon);
      }
    }
  });
}

function arbatMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  band(camX, 0.55, 62, (i, x) => {
    const w = 38 + Math.floor(hash(i * 7 + 1) * 16);
    const hgt = 36 + Math.floor(hash(i * 13 + 5) * 22);
    rect(ctx, x, HORIZON - hgt, w, hgt, pal.mid[i % pal.mid.length]);
    rect(ctx, x - 2, HORIZON - hgt - 2, w + 4, 2, pal.near[0]); // карниз
    if (hash(i * 11 + 3) < 0.4) rect(ctx, x + Math.floor(w / 2) - 4, HORIZON - hgt - 6, 8, 4, pal.near[1]); // фронтон
    rect(ctx, x + 4, HORIZON - 12, w - 8, 10, hash(i * 17) < 0.7 ? pal.windowLit : pal.windowDim);
    rect(ctx, x + 4, HORIZON - 12, w - 8, 1, pal.neon);
    const rows = Math.max(1, Math.floor((hgt - 20) / 10));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2 + (i % 2); c++) {
        const lit = hash(i * 31 + r * 7 + c * 13);
        rect(ctx, x + 6 + c * 12, HORIZON - hgt + 5 + r * 10, 4, 5, lit < 0.5 ? pal.windowLit : pal.windowDim);
      }
    }
  });
}

function towersMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  band(camX, 0.55, 88, (i, x) => {
    const w = 50 + Math.floor(hash(i * 7 + 1) * 24);
    const hgt = 56 + Math.floor(hash(i * 13 + 5) * 32);
    rect(ctx, x, HORIZON - hgt, w, hgt, pal.mid[i % pal.mid.length]);
    rect(ctx, x + Math.floor(w / 2) - 2, HORIZON - hgt, 4, hgt - 10, pal.skyTop); // разрез «книжки»
    const rows = Math.max(4, Math.floor((hgt - 8) / 8));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < Math.floor(w / 9); c++) {
        if (Math.abs(x + 6 + c * 8 - (x + Math.floor(w / 2))) < 5) continue; // разрез
        const lit = hash(i * 97 + r * 13 + c * 7);
        if (lit < 0.55) rect(ctx, x + 6 + c * 8, HORIZON - hgt + 4 + r * 8, 3, 4, lit < 0.4 ? pal.windowLit : pal.windowDim);
      }
    }
    if (hash(i * 3 + 1) < 0.6) rect(ctx, x + 2, HORIZON - 4, 2, 2, pal.warm);
    if (hash(i * 5 + 2) < 0.6) rect(ctx, x + w - 6, HORIZON - 4, 2, 2, '#c0392b');
  });
}

function riverMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  const g = ctx.createLinearGradient(0, 70, 0, HORIZON);
  g.addColorStop(0, '#10182e');
  g.addColorStop(1, pal.groundBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 70, 320, HORIZON - 70);
  band(camX, 0.55, 24, (i, x) => {
    const r = hash(i * 13 + 7);
    if (r < 0.62) {
      const wy = 74 + Math.floor(r * 30);
      const col = r < 0.14 ? pal.windowLit : r < 0.34 ? '#2a3a5e' : pal.groundTop;
      rect(ctx, x, wy, 3 + Math.floor(r * 14), 1, col);
    }
  });
  band(camX, 0.55, 88, (i, x) => {
    rect(ctx, x, 96, 2, 12, '#101624');
    rect(ctx, x, 94, 2, 2, pal.warm);
    rect(ctx, x, 100, 1, 6, 'rgba(255,184,77,0.35)');
    if (hash(i * 3) < 0.4) rect(ctx, x - 6, 100, 4, 8, pal.mid[0]);
  });
}

function penthouseMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  band(camX, 0.55, 120, (i, x) => {
    rect(ctx, x, 90, 4, HORIZON - 90, pal.near[0]);
    rect(ctx, x - 2, 90, 8, 2, pal.windowDim);
    rect(ctx, x - 2, 88, 8, 1, pal.windowLit);
    if (hash(i * 7) < 0.4) rect(ctx, x + 30, 96, 14, HORIZON - 96, '#0a0e18'); // кадка
  });
}

function metroMid(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  rect(ctx, 0, 40, 320, HORIZON - 40, pal.mid[0]);
  band(camX, 0.55, 48, (i, x) => {
    if (i % 2 === 0) rect(ctx, x, 40, 48, HORIZON - 40, pal.mid[1]);
    rect(ctx, x, 40, 1, HORIZON - 40, pal.groundBottom); // шов
  });
  band(camX, 0.55, 120, (_i, x) => {
    rect(ctx, x, 40, 8, 6, '#0a0e18');
    rect(ctx, x + 8, 46, 4, 4, '#0a0e18');
    rect(ctx, x - 4, 46, 4, 4, '#0a0e18');
  });
  band(camX, 0.55, 96, (i, x) => {
    rect(ctx, x, 44, 4, HORIZON - 44, pal.near[0]);
    rect(ctx, x + 1, 48, 2, 22, pal.windowDim);
    if (hash(i * 7) < 0.5) rect(ctx, x + 30, 60, 26, 2, '#0a0e18'); // труба
    if (hash(i * 11) < 0.4) rect(ctx, x + 40, 70, 8, 6, '#0a0e18'); // щиток
    if (hash(i * 13) < 0.3) rect(ctx, x + 20, 78, 10, 14, pal.mid[2]); // дверь в тоннель
    if (hash(i * 17) < 0.35) {
      rect(ctx, x + 8, 58, 12, 16, pal.near[1]); // рекламный щит
      rect(ctx, x + 9, 59, 10, 6, hash(i * 19) < 0.5 ? '#3a4a7a' : '#5a3a4a');
    }
  });
  band(camX, 0.55, 64, (i, x) => {
    rect(ctx, x, 46, 6, 2, hash(i * 3) < 0.7 ? pal.warm : pal.windowDim);
    rect(ctx, x + 1, 48, 4, 5, 'rgba(255,184,77,0.12)');
  });
}

function drawMid(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  const pal = actPalette(act);
  if (act === 2) return metroMid(ctx, camX, pal);
  if (act === 5) return riverMid(ctx, camX, pal);
  if (act === 6) return penthouseMid(ctx, camX, pal);
  // Бутово (акты 0/1): фасады — только PNG-город в drawStreetWall, старые тёмные
  // многоэтажки с окнами больше не рисуются
  if (act === 0 || act === 1) return;
  if (act === 3) return arbatMid(ctx, camX, pal);
  if (act === 4) return towersMid(ctx, camX, pal);
  return cozyMid(ctx, camX, pal);
}

// ---- Земля / пол (горизонт 108 → низ экрана) ----

function drawGround(ctx: CanvasRenderingContext2D, act: number, camX: number): void {
  const pal = actPalette(act);
  if (act === 2) {
    // платформа метро
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, pal.groundTop);
    g.addColorStop(1, pal.groundBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    // швы плитки — по мировым координатам, не «плывут»
    for (let wx = Math.floor(camX / 24) * 24; wx < camX + 344; wx += 24) {
      rect(ctx, wx - camX, HORIZON, 1, 72, pal.skyLow);
    }
    rect(ctx, 0, HORIZON + 4, 320, 2, pal.warm); // линия безопасности
    return;
  }
  if (act === 6) {
    // терраса крыши: плиты + кромка
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, pal.groundTop);
    g.addColorStop(1, pal.groundBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    rect(ctx, 0, HORIZON, 320, 2, pal.near[0]); // кромка террасы
    for (let wx = Math.floor(camX / 32) * 32; wx < camX + 352; wx += 32) {
      rect(ctx, wx - camX, HORIZON + 2, 1, 70, pal.groundBottom);
    }
    return;
  }
  // улица/тротуар
  ensureStreetProps();
  const isStreet = isStreetAct(act);
  const walkBottom = isStreet ? ROAD_Y : 180; // низ тротуара (выше дороги — у улиц)
  const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
  g.addColorStop(0, pal.groundTop);
  g.addColorStop(1, pal.groundBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, 320, 180 - HORIZON);
  // кромка тротуара: рваный снег по мировым координатам (не сплошная линейка)
  for (let wx = Math.floor(camX / 8) * 8; wx < camX + 328; wx += 8) {
    const r = hash(wx * 3 + 7);
    if (r < 0.78) rect(ctx, wx - camX, HORIZON, 8, r < 0.4 ? 2 : 1, r < 0.5 ? C.snowGround : '#aab6c2');
  }

  // швы тротуарной плитки (мировые) — только по плоскости ходьбы
  for (let wx = Math.floor(camX / 32) * 32; wx < camX + 352; wx += 32) {
    const sx = wx - camX;
    rect(ctx, sx, HORIZON + 2, 1, walkBottom - HORIZON - 2, 'rgba(10,14,24,0.6)');
  }
  // пятна затёртого снега/грязи в плоскости ходьбы — оживляют низ кадра
  for (let wx = Math.floor(camX / 26) * 26; wx < camX + 346; wx += 26) {
    const i = Math.floor(wx / 26);
    const r = hash(i * 11 + act * 7);
    if (r < 0.4) {
      const sx = wx - camX + Math.floor(r * 40);
      const sy = HORIZON + 10 + Math.floor(hash(i * 5) * (walkBottom - HORIZON - 20));
      rect(ctx, sx, sy, 3 + Math.floor(r * 10), 2, r < 0.15 ? '#3a4358' : pal.windowDim);
    }
  }

  if (isStreet) {
    // полоса сугробов вдоль бордюра тротуара
    curbSnow(ctx, camX);
    // парковочный ряд: тёмная полоса (машины рисует drawParkedCars поверх персонажей)
    rect(ctx, 0, PARK_Y, 320, ROAD_Y - PARK_Y, '#12161f');

    // проезжая часть внизу: асфальт + прерывистая разметка + бордюр
    rect(ctx, 0, ROAD_Y, 320, 180 - ROAD_Y, '#0e131c');
    for (let wx = Math.floor(camX / 26) * 26; wx < camX + 346; wx += 26) {
      rect(ctx, wx - camX, ROAD_Y + 10, 10, 1, '#3a4358'); // прерывистая разметка
    }
    rect(ctx, 0, ROAD_Y, 320, 1, '#3a4358'); // бордюр
  }

  for (let wx = Math.floor(camX / 90) * 90; wx < camX + 410; wx += 90) {
    const i = Math.floor(wx / 90);
    if (hash(i * 7 + act * 31) < 0.55) {
      const sx = wx - camX;
      const w = 10 + Math.floor(hash(i * 13) * 14);
      // сугроб у горизонта — белая шапка с теневой кромкой
      rect(ctx, sx, HORIZON - 2, w, 3, C.snowGround);
      rect(ctx, sx + 1, HORIZON + 1, w - 2, 1, '#aab6c2');
    }
  }
}

// ---- Достопримечательности (1× слой, синхронно с миром уровня) ----

function escalator(ctx: CanvasRenderingContext2D, x: number, y: number, pal: ActPalette): void {
  for (let s = 0; s < 10; s++) rect(ctx, x + s * 4, y - s * 3, 4, 3, pal.near[0]);
}

function metroLandmarks(ctx: CanvasRenderingContext2D, camX: number, pal: ActPalette): void {
  for (let wx = 80; wx < 4200; wx += 160) {
    const sx = wx - camX;
    if (sx < -20 || sx > 320) continue;
    rect(ctx, sx, 40, 10, HORIZON - 40, pal.near[0]);
    rect(ctx, sx - 2, 40, 14, 3, pal.windowDim);
    sign(ctx, sx + 1, 46, 'М', '#c0392b', 6);
  }
  const ex1 = 450 - camX;
  if (ex1 > -60 && ex1 < 320) escalator(ctx, ex1, 100, pal);
  const ex2 = 3950 - camX;
  if (ex2 > -60 && ex2 < 320) escalator(ctx, ex2, 100, pal);
}

function bridge(ctx: CanvasRenderingContext2D, camX: number): void {
  const bx = 900 - camX * 0.5;
  if (bx < -120 || bx > 340) return;
  rect(ctx, bx, 80, 4, HORIZON - 80, '#2a3550');
  rect(ctx, bx + 70, 80, 4, HORIZON - 80, '#2a3550');
  rect(ctx, bx - 4, 78, 82, 4, '#2a3550');
  for (let t = bx - 4; t < bx + 78; t += 6) rect(ctx, t, 74, 3, 4, '#3a4568');
  // огни моста + отражение
  for (let t = bx; t < bx + 76; t += 12) {
    rect(ctx, t, 76, 2, 2, '#ffb84d');
    rect(ctx, t, 84, 1, 8, 'rgba(255,184,77,0.25)');
  }
}

function fireworks(ctx: CanvasRenderingContext2D): void {
  const bursts: ReadonlyArray<readonly [number, number]> = [
    [60, 26],
    [210, 18],
    [150, 42],
  ];
  for (const [fx, fy] of bursts) {
    rect(ctx, fx - 6, fy, 4, 1, '#ffb84d');
    rect(ctx, fx + 3, fy, 4, 1, '#ffb84d');
    rect(ctx, fx, fy - 6, 1, 4, '#ffb84d');
    rect(ctx, fx, fy + 3, 1, 4, '#ffb84d');
    rect(ctx, fx - 2, fy - 2, 1, 1, '#ff7b00');
    rect(ctx, fx + 2, fy + 2, 1, 1, '#ff7b00');
  }
}

function drawLandmarks(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  buildings: readonly BuildingSprite[] | undefined,
): void {
  const pal = actPalette(act);
  // Бутово: весь 1×-слой — только PNG-город из butovoWall (см. drawStreetWall)
  if (act === 0 || act === 1) return;
  if (buildings && buildings.length > 0) {
    for (const b of buildings) {
      const x = b.x - camX; // 1× слой — совпадает с мировыми координатами уровня
      if (x < -64 || x > 320) continue;
      landmark(ctx, x, b.sprite, b.hasChristmasTree ?? false, pal);
    }
    return;
  }
  if (act === 2) metroLandmarks(ctx, camX, pal);
  else if (act === 5) bridge(ctx, camX);
  else if (act === 6) fireworks(ctx);
}

// ---- Стена улицы (1× слой): дома между лэндмарками, всё из seed ----

/** 16-битные PNG-пропсы улицы Бутово (`public/assets/props/`), scale 0.5 от логики 320×180. */
const STREET_PROP_IDS = [
  'building_chayhana',
  'building_shaurma',
  'building_produkty24',
  'building_panelka5',
  'prop_busstop',
  'prop_tree',
  'prop_bin',
] as const;
type StreetPropId = (typeof STREET_PROP_IDS)[number];

/** Размеры PNG в логических px (исходник × 0.5) — fallback, пока картинка не загружена. */
const PROP_SIZE: Record<StreetPropId, { w: number; h: number }> = {
  building_chayhana: { w: 76, h: 46 },
  building_shaurma: { w: 53, h: 38 },
  building_produkty24: { w: 263, h: 65 },
  building_panelka5: { w: 358, h: 215 },
  prop_busstop: { w: 62, h: 38 },
  prop_tree: { w: 29, h: 40 },
  prop_bin: { w: 12, h: 17 },
};

/**
 * Верхняя граница тротуара — линия стен домов (совпадает с `walkBoundsY[0]`
 * актов 0/1). Нижний край всех зданий/пристенных пропсов — здесь, а не у бордюра.
 */
const WALK_MIN_Y = 114;
/** Урны ставятся у бордюра дороги. */
/** Передняя кромка тротуара: на 3px ниже нижней границы ходьбы — кроссовки не наезжают на стенку. */
const CURB_Y = PARK_Y + 3;

/** Масштаб PNG-пропса (исходник 2× от логики 320×180). Чайхана/ёлка чуть крупнее. */
const PROP_SCALE: Partial<Record<StreetPropId, number>> = {
  building_chayhana: 0.62,
  prop_tree: 0.58,
};
function propScale(id: StreetPropId): number {
  return PROP_SCALE[id] ?? 0.5;
}
/** Размер пропса в логических px: реальный PNG, если загружен, иначе `PROP_SIZE`. */
function propSize(id: StreetPropId): { w: number; h: number } {
  const bg = getBackdrop(id);
  if (bg) {
    return { w: Math.max(1, Math.round(bg.width * 0.5)), h: Math.max(1, Math.round(bg.height * 0.5)) };
  }
  return { ...PROP_SIZE[id] };
}
/** Все PNG улицы уже загружены (в Vitest/до загрузки — `false`, рисуется процедурка). */
function streetAssetsReady(): boolean {
  return STREET_PROP_IDS.every((id) => hasBackdrop(id));
}

/** Поставить пропсы в очередь загрузки (без Image — тихий no-op). */
function ensureStreetProps(): void {
  for (const id of STREET_PROP_IDS) preloadBackdrop(id);
  for (const id of CAR_PNG_IDS) preloadBackdrop(id);
}

/** Один PNG-пропс с привязкой нижнего края (по умолчанию — стена домов); `false` — не готов. */
function streetProp(ctx: CanvasRenderingContext2D, id: StreetPropId, x: number, bottomY = WALK_MIN_Y): boolean {
  return drawProp(ctx, id, x, bottomY, propScale(id));
}

/** Тонкий вал снега (2–3px) строго под цоколем — не залезает на двери/ступеньки. */
function snowDrift(ctx: CanvasRenderingContext2D, x: number, w: number, y = WALK_MIN_Y): void {
  if (w <= 0) return;
  const key = Math.round(x);
  for (let s = 0; s < w; s += 3) {
    const sw = Math.min(3, Math.ceil(w - s));
    const hgt = 2 + (hash(key * 5 + s) < 0.3 ? 1 : 0);
    rect(ctx, x + s, y - 1, sw, hgt, hash(key + s * 7) < 0.35 ? '#c3ccd6' : C.snowGround);
    rect(ctx, x + s, y - 1, sw, 1, '#eef4f8');
  }
}

/** Полоса сугроба вдоль бордюра тротуара, по мировым координатам. */
function curbSnow(ctx: CanvasRenderingContext2D, camX: number): void {
  for (let wx = Math.floor(camX / 16) * 16; wx < camX + 336; wx += 16) {
    const i = Math.floor(wx / 16);
    const r = hash(i * 7 + 11);
    if (r < 0.15) continue;
    const sx = wx - camX;
    const hgt = 1 + Math.round(r * 2);
    // сугроб в тени — холодный серо-голубой, тёплый только там, где светит фонарь
    const x0 = wx;
    const lit = Math.abs(((x0 - 140) % 260 + 260) % 260) < 46;
    rect(ctx, sx, PARK_Y - hgt, 16, hgt, r < 0.5 ? '#5b6a80' : '#4e5c72');
    rect(
      ctx,
      sx + Math.floor(r * 8),
      PARK_Y - hgt,
      4 + Math.floor(r * 6),
      1,
      lit ? '#ffcf7a' : '#8a99ad',
    );
  }
}

/**
 * Hi-Bit дома/пропсы Бутово (act 0 и 1) вместо серых коробок.
 * Возвращает `false`, если хоть один PNG ещё не готов — тогда рисуй процедурку.
 */
function butovoWall(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  buildings: readonly BuildingSprite[] | undefined,
): boolean {
  const chayhana = propSize('building_chayhana');
  const tree = propSize('prop_tree');
  const bin = propSize('prop_bin');
  const shop = buildings?.find((b) => b.sprite === 'shop_chaikhana');
  // сугробы копятся и рисуются ПОСЛЕ фасадов тонкой полоской у цоколя
  const snow: (() => void)[] = [];
  const drift = (x: number, w: number, y = WALK_MIN_Y) => snow.push(() => snowDrift(ctx, x, w, y));

  // стартовая точка: «Чайхана» у спавна/триггера Али + новогодняя ёлка (у стены) и бак (у бордюра).
  // Всё считается от мировых координат — при скролле расстановка не сдвигается.
  const shopWorldX = shop ? shop.x : 24;
  const chX = shopWorldX - camX;
  let ok = true;
  if (chX > -chayhana.w - 24 && chX < 320) {
    ok = streetProp(ctx, 'building_chayhana', chX, WALK_MIN_Y) && ok;
    drift(chX - 2, chayhana.w + 4);
  }
  const tx = chX + chayhana.w + 2;
  if (tx > -tree.w - 12 && tx < 320) {
    ok = streetProp(ctx, 'prop_tree', tx, WALK_MIN_Y) && ok;
    drift(tx - 4, tree.w + 8);
  }
  const bx = chX - bin.w - 3;
  if (bx > -bin.w - 8 && bx < 320) {
    ok = streetProp(ctx, 'prop_bin', bx, CURB_Y) && ok;
    drift(bx - 1, bin.w + 2, CURB_Y);
  }

  // дальше по улице: панелька → продукты → шаурма у стены; между домами — остановка/ёлка/бак.
  // Курсор — мировая координата (не экранная), поэтому дома не прыгают и не исчезают.
  const ROW: readonly StreetPropId[] = ['building_panelka5', 'building_produkty24', 'building_shaurma'];
  const FILLERS: readonly StreetPropId[] = ['prop_busstop', 'prop_tree', 'prop_bin'];
  const startWorldX = shopWorldX + chayhana.w + tree.w + 14;
  let cursorW = startWorldX;
  for (let k = 0; k < 10 && cursorW - camX < 320 + 400; k++) {
    const id = ROW[k % ROW.length];
    const box = propSize(id);
    const sx = cursorW - camX;
    if (sx + box.w > -8 && sx < 328) {
      ok = streetProp(ctx, id, sx, WALK_MIN_Y) && ok;
      drift(sx - 3, box.w + 6);
    }
    cursorW += box.w + 6;
    const filler = FILLERS[(k + act) % FILLERS.length];
    const fbox = propSize(filler);
    const fxW = cursorW + 2 + Math.floor(hash(cursorW * 5 + act) * 10);
    const fx = fxW - camX;
    if (fx + fbox.w > -8 && fx < 328) {
      // урна — у бордюра, остановка и ёлка — у стены домов
      const baseY = filler === 'prop_bin' ? CURB_Y : WALK_MIN_Y;
      ok = streetProp(ctx, filler, fx, baseY) && ok;
      drift(fx - 2, fbox.w + 4, baseY);
    }
    cursorW = fxW + fbox.w + 10;
  }
  for (const draw of snow) draw();
  return ok;
}

/** Тёмная кромка строения (слева/справа/снизу) — отделяет передний план от фона. */
function edge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  rect(ctx, x, y, 1, h, color);
  rect(ctx, x + w - 1, y, 1, h, color);
  rect(ctx, x, y + h - 1, w, 1, color);
}

/** Ларёк: корпус с витриной-прилавком и вывеской. */
function kiosk(ctx: CanvasRenderingContext2D, sx: number, w: number, pal: ActPalette): void {
  rect(ctx, sx, HORIZON - 18, w, 18, pal.near[1]); // корпус
  edge(ctx, sx, HORIZON - 18, w, 18, pal.groundBottom); // кромка
  rect(ctx, sx - 1, HORIZON - 21, w + 2, 3, '#3a2a20'); // крыша-навес
  rect(ctx, sx - 1, HORIZON - 21, w + 2, 1, C.snowGround); // снег
  rect(ctx, sx + 4, HORIZON - 11, w - 8, 7, pal.windowLit); // витрина
  rect(ctx, sx + 4, HORIZON - 11, w - 8, 1, '#8a5a30'); // прилавок
  rect(ctx, sx + 3, HORIZON - 15, w - 6, 2, pal.neon); // вывеска
  rect(ctx, sx + 5, HORIZON - 14, w - 10, 1, pal.windowDim);
}

/** Магазин: низкий фасад с витриной, дверью и вывеской. */
function shopFront(ctx: CanvasRenderingContext2D, sx: number, w: number, pal: ActPalette): void {
  rect(ctx, sx, HORIZON - 24, w, 24, pal.near[0]); // корпус
  edge(ctx, sx, HORIZON - 24, w, 24, pal.groundBottom); // кромка
  rect(ctx, sx, HORIZON - 24, w, 2, '#8a5a30'); // карниз
  rect(ctx, sx, HORIZON - 24, w, 1, C.snowGround); // снег
  rect(ctx, sx + 3, HORIZON - 14, w - 14, 10, pal.windowLit); // витрина
  rect(ctx, sx + 3, HORIZON - 14, w - 14, 1, pal.neon);
  rect(ctx, sx + w - 10, HORIZON - 11, 7, 11, '#0a0e18'); // дверь
  rect(ctx, sx + w - 9, HORIZON - 10, 5, 10, '#241a10');
  rect(ctx, sx + w - 7, HORIZON - 6, 1, 1, pal.warm); // ручка
  rect(ctx, sx + 3, HORIZON - 20, w - 6, 3, pal.neon); // вывеска
  rect(ctx, sx + 5, HORIZON - 19, w - 10, 1, pal.windowDim);
}

/** Остановка: крыша на опорах, стеклянная стенка, знак «А», скамейка. */
function busStop(ctx: CanvasRenderingContext2D, sx: number, w: number): void {
  rect(ctx, sx, HORIZON - 20, w, 3, '#3a4a5a'); // крыша
  rect(ctx, sx + 1, HORIZON - 21, w - 2, 1, C.snowGround);
  rect(ctx, sx + 3, HORIZON - 4, 1, 4, '#3a4a5a'); // опоры
  rect(ctx, sx + w - 4, HORIZON - 4, 1, 4, '#3a4a5a');
  rect(ctx, sx + 5, HORIZON - 13, w - 10, 9, '#16202e'); // стеклянная стенка
  rect(ctx, sx + 5, HORIZON - 13, w - 10, 1, '#2a3350');
  rect(ctx, sx + Math.floor(w / 2) - 4, HORIZON - 18, 8, 6, '#8a2a2a'); // знак «А»
  sign(ctx, sx + Math.floor(w / 2) - 2, HORIZON - 17, 'А', '#dfe6e9', 5);
  rect(ctx, sx + Math.floor(w / 2) - 6, HORIZON - 4, 12, 2, '#5a3f20'); // скамейка
  rect(ctx, sx + Math.floor(w / 2) - 5, HORIZON - 2, 1, 2, '#3a2a18');
  rect(ctx, sx + Math.floor(w / 2) + 4, HORIZON - 2, 1, 2, '#3a2a18');
}

/** Небольшой дом (2 этажа): подъезд + окна + номер дома. */
function smallBuilding(ctx: CanvasRenderingContext2D, sx: number, w: number, pal: ActPalette, seed: number): void {
  const h = 44;
  rect(ctx, sx, HORIZON - h, w, h, pal.near[2]); // корпус
  edge(ctx, sx, HORIZON - h, w, h, pal.groundBottom); // кромка
  rect(ctx, sx, HORIZON - h, w, 2, '#8a6a40'); // карниз
  rect(ctx, sx, HORIZON - h, w, 1, C.snowGround); // снег
  // номер дома: растёт слева направо (чётная сторона), а не случайный
  const num = 2 + Math.floor(seed / 60) * 2;
  rect(ctx, sx + 4, HORIZON - h + 4, 9, 6, '#3a2a20');
  sign(ctx, sx + 5, HORIZON - h + 5, String(num), '#dfe6e9', 5);
  // окна двух этажей
  const cols = 2 + Math.floor(hash(seed + 7) * 2); // 2..3
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      const lx = sx + 6 + c * ((w - 12) / cols);
      const ly = HORIZON - h + 14 + r * 15;
      const lit = hash(seed * 11 + r * 5 + c);
      rect(ctx, lx, ly, 7, 9, '#0a0e18');
      rect(ctx, lx + 1, ly + 1, 5, 7, lit < 0.4 ? pal.windowLit : pal.windowDim);
    }
  }
  // подъезд
  rect(ctx, sx + w - 13, HORIZON - 12, 9, 12, '#0a0e18');
  rect(ctx, sx + w - 12, HORIZON - 11, 7, 11, '#241a10');
  rect(ctx, sx + w - 7, HORIZON - 6, 1, 1, pal.warm); // ручка
  rect(ctx, sx + w - 15, HORIZON - 15, 13, 3, '#3a2a20'); // козырёк
}

/** Передний план: невысокие ларьки/магазины/остановки + небольшие дома. */
function streetHouse(ctx: CanvasRenderingContext2D, wx: number, sx: number, act: number): void {
  const pal = actPalette(act);
  const w = 30 + Math.floor(hash(wx + 5) * 16); // 30..46
  const r = hash(wx * 7 + 3);
  // меньше ларьков: ~40% небольшие дома, остальное — магазины/остановки/ларьки
  if (r < 0.4) smallBuilding(ctx, sx, w, pal, wx);
  else if (r < 0.68) shopFront(ctx, sx, w, pal);
  else if (r < 0.86) busStop(ctx, sx, w);
  else kiosk(ctx, sx, w, pal);
}

/** Сплошная уличная стена между лэндмарками (только уличные акты). */
function drawStreetWall(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  buildings: readonly BuildingSprite[] | undefined,
): void {
  if (act === 2 || act === 5 || act === 6) return;
  if (act === 0 || act === 1) {
    // Бутово: только 16-битный PNG-город (было/стало грузится — ждём PNG,
    // старые серые коробки и «ЧАЙХАНА» не рисуем никогда)
    if (streetAssetsReady()) butovoWall(ctx, camX, act, buildings);
    return;
  }
  const SLOT = 60; // плотный ряд ларьков/магазинов/остановок
  for (let wx = Math.floor((camX - 60) / SLOT) * SLOT; wx < camX + 384; wx += SLOT) {
    // не перекрывать лэндмарки конфига
    const clash = buildings?.some((b) => wx + SLOT > b.x - 14 && wx < b.x + 68);
    if (clash) continue;
    // редкие пропуски — проулки/дворы
    if (hash(wx * 3 + act) < 0.18) continue;
    streetHouse(ctx, wx, wx - camX, act);
  }
}

function drawMoon(ctx: CanvasRenderingContext2D, act: number): void {
  const pal = actPalette(act);
  ctx.fillStyle = C.moon;
  ctx.beginPath();
  ctx.arc(270, 24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.skyTop;
  ctx.beginPath();
  ctx.arc(274, 22, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawSky(ctx: CanvasRenderingContext2D, act: number): void {
  const pal = actPalette(act);
  if (act === 2) {
    // подземелье: тёмный свод без неба и луны
    const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#05070d');
    g.addColorStop(1, pal.far[0]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, HORIZON);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 320, HORIZON);
  drawMoon(ctx, act);
}

/** Фон конкретного акта: уникальные силуэты на параллакс-слоях + достопримечательности из buildings. */
export function drawActBackground(
  ctx: CanvasRenderingContext2D,
  camX: number,
  actId: number,
  buildings?: readonly BuildingSprite[],
): void {
  const act = Math.max(0, Math.min(6, Math.floor(actId)));
  drawSky(ctx, act);
  drawFar(ctx, camX, act);
  drawMidPlan(ctx, camX, act);
  drawMid(ctx, camX, act);
  drawGround(ctx, act, camX);
  drawStreetWall(ctx, camX, act, buildings);
  drawLandmarks(ctx, camX, act, buildings);
}

/**
 * Средний план Бутово между далёкой панорамой и уличной стеной: мягкая дымка
 * у подножия высоток (Y 85..114) + непрерывная линия забора, сугробов и кустов
 * на параллаксе 0.45 вдоль `WALK_MIN_Y` — убирает «обрыв» фона.
 */
export function drawMidPlan(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  if (act !== 0 && act !== 1) return;
  const pal = actPalette(act);
  // 1) дымка/тень: дальние основания зданий растворяются в глубине
  const haze = ctx.createLinearGradient(0, 85, 0, WALK_MIN_Y);
  haze.addColorStop(0, 'rgba(10,16,34,0)');
  haze.addColorStop(0.6, 'rgba(10,16,34,0.45)');
  haze.addColorStop(1, 'rgba(8,12,26,0.85)');
  ctx.save();
  ctx.fillStyle = haze;
  ctx.fillRect(0, 85, 320, WALK_MIN_Y - 85);
  ctx.restore();

  // 2) Hi-Bit слой среднего плана: параллакс 0.45, низ на WALK_MIN_Y + 2
  if (!hasBackdrop('act1_midground')) preloadBackdrop('act1_midground');
  const midDrawn = drawBackdrop(ctx, 'act1_midground', {
    camX,
    factor: 0.45,
    bottomY: WALK_MIN_Y - 10,
    scale: 0.5,
    // темнее передних домов, светлее дальних многоэтажек
    filter: 'brightness(0.52) saturate(0.8)',
  });
  if (midDrawn) {
    // ворота гаражей приподняты: под ними плотная полоса ночного снега/земли до WALK_MIN_Y
    rect(ctx, 0, WALK_MIN_Y - 10, 320, 10, '#1a2030');
    rect(ctx, 0, WALK_MIN_Y - 10, 320, 1, '#2c3547');
    rect(ctx, 0, WALK_MIN_Y - 2, 320, 2, '#232b39');
    return;
  }

  // 3) процедурный fallback (без Image/до загрузки PNG)
  const px = Math.floor(camX * 0.45);
  for (let wx = Math.floor(px / 46) * 46; wx < px + 320; wx += 46) {
    const sx = wx - px;
    const r = hash(wx * 7 + 3);
    if (r > 0.62) continue; // промежутки
    const bw = 6 + Math.floor(r * 9);
    const bh = 8 + Math.floor(hash(wx * 11) * 7);
    const bx = sx + Math.floor(hash(wx * 5) * 18);
    rect(ctx, bx + Math.floor(bw / 2) - 1, WALK_MIN_Y - bh, 2, bh, '#101725'); // ствол
    rect(ctx, bx, WALK_MIN_Y - bh - 3, bw, 5, '#16203a'); // крона (тень)
    rect(ctx, bx + 1, WALK_MIN_Y - bh - 4, bw - 2, 2, '#1c2842');
    rect(ctx, bx + 1, WALK_MIN_Y - bh - 4, Math.max(2, bw - 4), 1, '#7d8ba6'); // снег на ветках
  }
  // невысокий заснеженный бетонный забор/парапет
  const WALL_H = 9;
  rect(ctx, 0, WALK_MIN_Y - WALL_H, 320, WALL_H, '#2b3444');
  rect(ctx, 0, WALK_MIN_Y - WALL_H, 320, 1, '#8d9bb2'); // верхняя кромка
  rect(ctx, 0, WALK_MIN_Y - WALL_H + 1, 320, 1, pal.windowDim);
  for (let wx = Math.floor(camX / 34) * 34; wx < camX + 340; wx += 34) {
    const sx = wx - camX;
    rect(ctx, sx, WALK_MIN_Y - WALL_H - 1, 2, WALL_H + 1, '#232b39');
    rect(ctx, sx - 1, WALK_MIN_Y - WALL_H - 2, 4, 2, '#96a4bb');
  }
  // полоса сугробов вдоль основания забора
  for (let wx = Math.floor(camX / 12) * 12; wx < camX + 336; wx += 12) {
    const sx = wx - camX;
    const r = hash(wx * 13 + 5);
    rect(ctx, sx, WALK_MIN_Y - 2, 12, 2, r < 0.5 ? '#5b6a80' : '#4e5c72');
    if (r < 0.4) rect(ctx, sx + 2, WALK_MIN_Y - 3, 6, 1, '#8a99ad');
  }
}

/** Совместимый экспорт: старый вызов drawBackground(ctx, camX) рисует акт 0; actId — опционально. */
export function drawBackground(ctx: CanvasRenderingContext2D, camX: number, actId = 0): void {
  drawActBackground(ctx, camX, actId);
}

/**
 * Припаркованные у обочины машины Бутово — ближний к камере план: рисуются
 * ПОСЛЕ тротуара, пропсов и персонажей, поверх урн у бордюра.
 */
export function drawParkedCars(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  if (act !== 0 && act !== 1) return;
  const ground = PARK_Y + 9;
  for (let worldX = carStripStart(camX); worldX < camX + 340; ) {
    const sx = worldX - camX;
    const step = carStripStep(act, worldX);
    drawPngCar(ctx, act, worldX, sx, ground);
    // без PNG процедурный трафик в Бутово отключён: старые машины-коробки
    // давали плоские прямоугольники на дороге — пусть лучше будет пустая полоса
    worldX += step;
  }
}

export function drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  // столб
  ctx.fillStyle = '#1c2338';
  ctx.fillRect(x - 1, y - 32, 3, 32);
  // кронштейн к дороге
  ctx.fillStyle = '#1c2338';
  ctx.fillRect(x + 1, y - 33, 8, 3);
  // плафон
  ctx.fillStyle = C.lampGlow;
  ctx.beginPath();
  ctx.arc(x + 7, y - 32, 3, 0, Math.PI * 2);
  ctx.fill();
  // ореол света на земле
  ctx.fillStyle = 'rgba(255,184,77,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 5, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---- Уличные предметы (1× слой, детерминированы мировым x) ----

function bench(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x, y - 4, 14, 2, '#4a3a26'); // сиденье
  rect(ctx, x, y - 7, 14, 1, '#4a3a26'); // спинка
  rect(ctx, x + 1, y - 8, 12, 1, C.snowGround); // снег на спинке
  rect(ctx, x + 2, y - 2, 2, 2, '#2a2018');
  rect(ctx, x + 10, y - 2, 2, 2, '#2a2018');
}

function streetBin(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x, y - 8, 7, 8, '#37455a');
  rect(ctx, x - 1, y - 9, 9, 2, '#4a5a6a'); // крышка
  rect(ctx, x, y - 10, 7, 1, C.snowGround); // снег
  rect(ctx, x + 2, y - 6, 1, 4, '#2a3546');
  rect(ctx, x + 4, y - 6, 1, 4, '#2a3546');
}

function snowPile(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  const w = 10 + Math.floor(hash(seed) * 10);
  rect(ctx, x, y - 3, w, 3, C.snowGround);
  rect(ctx, x + 2, y - 5, w - 5, 2, C.snowGround);
  rect(ctx, x + 1, y, w - 2, 1, '#aab6c2');
}

function roadSign(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  rect(ctx, x, y - 14, 1, 14, '#3a4358');
  if (hash(seed) < 0.5) {
    rect(ctx, x - 3, y - 19, 7, 6, '#2a4a8a'); // пешеходный
    rect(ctx, x - 1, y - 17, 3, 3, '#dfe6e9');
  } else {
    rect(ctx, x - 3, y - 19, 7, 6, '#8a2a2a'); // запрещающий
    rect(ctx, x - 2, y - 17, 5, 2, '#dfe6e9');
  }
  rect(ctx, x - 3, y - 20, 7, 1, C.snowGround);
}

/** PNG-машины улицы Бутово (`public/assets/props/car_*.png`), рисуются 1:1 в буфер 640×360 (scale 0.5). */
const CAR_PNG_IDS = ['car_0', 'car_1', 'car_2', 'car_3'] as const;

/** Шаг между машинами вдоль дороги: 135–175 логических px по мировому X. */
function carStripStep(act: number, worldX: number): number {
  return 135 + Math.floor(hash(worldX * 0.37 + act * 13.7) * 41);
}

/** Первая машина левее левого края экрана — шаг детерминирован от мирового X. */
function carStripStart(camX: number): number {
  let x = 0;
  // шаг зависит от предыдущего X, поэтому идём от нуля (быстро, шагов немного)
  while (x > camX - 200) x -= 170;
  while (x < camX - 200) x += carStripStep(0, x);
  return x;
}

/**
 * Нарисовать PNG-машину в мировой точке `worldX`. Возвращает `false`, если картинка
 * ещё не загружена (тогда вызывающий рисует процедурный fallback). Каждый 5-й слот —
 * пустой карман (разметка остаётся от полосы парковки).
 */
function drawPngCar(ctx: CanvasRenderingContext2D, act: number, worldX: number, sx: number, ground: number): boolean {
  const r = hash(worldX * 0.11 + act * 3.1);
  if (r < 0.18) return true; // редкий пустой карман
  const id = CAR_PNG_IDS[Math.floor(hash(worldX * 0.53 + act) * CAR_PNG_IDS.length) % CAR_PNG_IDS.length];
  const img = getBackdrop(id);
  if (!img) {
    preloadBackdrop(id);
    return false;
  }
  const w = Math.round(img.width * 0.5);
  const h = Math.round(img.height * 0.5);
  const left = Math.round(sx);
  const top = ground - h;
  // мягкая контактная тень под колёсами
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(left + 3, ground - 2, w - 6, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(left + 1, ground, w - 2, 1);
  ctx.drawImage(img.image, left, top, w, h);
  ctx.restore();
  return true;
}

function garlandPole(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  rect(ctx, x, y - 22, 2, 22, '#1c2338');
  // провисшая гирлянда к следующему столбу
  for (let g = 0; g <= 12; g++) {
    const gy = y - 22 + Math.round(Math.sin((g / 12) * Math.PI) * 5);
    const col = (g + Math.floor(hash(seed) * 3)) % 3 === 0 ? C.lampGlow : (g % 3 === 1 ? '#c0392b' : '#2ed573');
    rect(ctx, x + 2 + g * 4, gy, 1, 1, col);
  }
}

function metroBench(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x, y - 5, 16, 2, '#5a3f20');
  rect(ctx, x + 1, y - 3, 2, 3, '#3a2a18');
  rect(ctx, x + 13, y - 3, 2, 3, '#3a2a18');
}

function planter(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  rect(ctx, x, y - 5, 12, 5, '#2a3244');
  rect(ctx, x + 1, y - 6, 10, 1, C.snowGround);
  rect(ctx, x + 4, y - 11, 4, 6, '#16202e'); // карликовая ёлка
  rect(ctx, x + 5, y - 13, 2, 2, '#16202e');
  rect(ctx, x + 5, y - 9, 1, 1, C.lampGlow);
}

/** Голое зимнее дерево (полоса между домами и дорогой). */
function streetTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, seed: number): void {
  const h = 26 + Math.floor(hash(seed) * 14); // 26..40 — узнаваемая ёлка
  rect(ctx, x - 1, baseY - 4, 2, 4, '#5a3f20'); // ствол
  // ярусы хвои сужаются кверху
  let w = 16;
  let ty = baseY - 5;
  while (ty > baseY - h && w >= 2) {
    const lh = 6;
    rect(ctx, x - Math.floor(w / 2), ty - lh, w, lh, '#16202e'); // ярус
    rect(ctx, x - Math.floor(w / 2), ty - lh, w, 1, C.snowGround); // снег на ярусе
    if (hash(seed + ty) < 0.5) rect(ctx, x - Math.floor(w / 2) + 2, ty - lh + 2, 1, 1, '#ffd166'); // редкий огонёк
    w -= 4;
    ty -= lh;
  }
  rect(ctx, x - 1, baseY - h, 2, 2, '#16202e'); // макушка
  rect(ctx, x - 2, baseY - h, 4, 1, C.snowGround);
}

/**
 * Уличные предметы акта: фонари + детерминированные пропсы по слотам.
 * Рисуется ДО сущностей (предметы — за плоскостью ходьбы).
 */
export function drawProps(ctx: CanvasRenderingContext2D, camX: number, act: number, length: number): void {
  const pngStreet = act === 0 || act === 1; // Бутово: весь уличный декор — PNG в butovoWall
  // полоса деревьев между домами и дорогой
  if (isStreetAct(act)) {
    for (let wx = Math.floor((camX - 20) / 44) * 44; wx < camX + 340; wx += 44) {
      if (hash(wx * 3 + 1) < 0.22) continue; // пропуски
      if (pngStreet) continue; // Бутово: ёлки — PNG prop_tree в butovoWall
      streetTree(ctx, wx - camX + Math.floor(hash(wx) * 12), 116, wx * 7 + 3);
    }
  }

  // фонари на тротуаре (ниже проезжей части); Бутово — свет уже в PNG-атласе
  for (let wx = 140; wx < length && !pngStreet; wx += 260) {
    const sx = wx - camX;
    if (sx < -24 || sx > 344) continue;
    drawLamp(ctx, sx, isStreetAct(act) ? 140 : 112);
  }

  const SLOT = 90;
  for (let wx = Math.floor((camX - 40) / SLOT) * SLOT; wx < camX + 360; wx += SLOT) {
    if (wx < 0 || wx > length) continue;
    const i = Math.floor(wx / SLOT);
    const r = hash(i * 17 + act * 53);
    const sx = wx - camX + Math.floor(hash(i * 5 + 1) * 34);
    const y = 122;

    if (pngStreet) continue; // Бутово: скамейки/урны/знаки уже в PNG-декоре
    if (act === 2) {
      if (r < 0.3) metroBench(ctx, sx, 132);
      continue;
    }
    if (act === 6) {
      if (r < 0.35) planter(ctx, sx, 126);
      continue;
    }
    if (act === 5) {
      // набережная: парапет + скамейки к реке
      if (r < 0.3) bench(ctx, sx, y);
      else if (r < 0.45) snowPile(ctx, sx, y + 2, i);
      continue;
    }
    if (r < 0.14) bench(ctx, sx, y);
    else if (r < 0.26 && act !== 0 && act !== 1) streetBin(ctx, sx, y);
    else if (r < 0.4) snowPile(ctx, sx, y + 2, i);
    else if (r < 0.5) roadSign(ctx, sx, y, i);
    else if (act === 0 && r < 0.62) garlandPole(ctx, sx, y, i);
  }

  // парапет набережной — сплошной, по мировым координатам
  if (act === 5) {
    rect(ctx, 0, 106, 320, 2, '#2a3546');
    for (let wx = Math.floor(camX / 16) * 16; wx < camX + 336; wx += 16) {
      rect(ctx, wx - camX, 103, 2, 5, '#2a3546');
    }
    rect(ctx, 0, 105, 320, 1, C.snowGround);
  }
}

// ---- Объекты мира: интерактивы, разбиваемые, еда ----

/** Метка над интерактивом: крупный золотой шеврон ▼ с пульсирующим ореолом. */
function marker(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const p = 0.5 + 0.5 * Math.sin(time * 4);
  const my = Math.floor(y - 26 - p * 3);
  // мягкий ореол-подсветка
  ctx.globalAlpha = 0.28 + 0.24 * p;
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x - 6, my - 2, 12, 11);
  ctx.globalAlpha = 1;
  // шеврон вниз — белый с золотым центром
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 3, my, 7, 2);
  ctx.fillRect(x - 2, my + 2, 5, 2);
  ctx.fillRect(x - 1, my + 4, 3, 2);
  ctx.fillRect(x, my + 6, 1, 1);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x - 1, my + 1, 3, 2);
}

/** Визуал интерактива по id (дверь/метро/самокат/такси) + пульс-маркер (если active). */
export function drawInteractable(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  id: string,
  time: number,
  active = true,
): void {
  const sx = Math.floor(x);
  // магазины: вход нарисован на самом лэндмарке — только маркер
  if (/CHAIKHANA|PAWNSHOP/.test(id)) {
    if (active) marker(ctx, sx, y, time);
    return;
  }
  // ларёк с едой/напитками (можно купить еду и лотерейный билет)
  if (/FOOD_KIOSK/.test(id)) {
    rect(ctx, sx - 14, y - 22, 28, 22, '#3a2a20'); // корпус
    rect(ctx, sx - 15, y - 24, 30, 3, '#8a5a30'); // крыша-навес
    rect(ctx, sx - 15, y - 24, 30, 1, C.snowGround);
    rect(ctx, sx - 10, y - 14, 20, 10, C.windowLit); // витрина
    rect(ctx, sx - 10, y - 14, 20, 1, '#8a5a30'); // прилавок
    // пар от кружки
    rect(ctx, sx - 4, y - 19, 1, 2, '#dfe6e9');
    rect(ctx, sx + 2, y - 21, 1, 2, '#dfe6e9');
    rect(ctx, sx - 10, y - 18, 20, 2, '#ff7b00'); // вывеска
    if (active) marker(ctx, sx, y, time);
    return;
  }
  if (/SCOOTER|BIKE/.test(id)) {
    // самокат: дека, колёса, руль
    rect(ctx, sx - 7, y - 3, 14, 2, '#3a4358');
    rect(ctx, sx - 8, y - 1, 3, 3, '#10152a');
    rect(ctx, sx + 5, y - 1, 3, 3, '#10152a');
    rect(ctx, sx + 6, y - 12, 2, 10, '#3a4358');
    rect(ctx, sx + 4, y - 13, 6, 2, '#4a5a6a');
    rect(ctx, sx - 6, y - 4, 12, 1, C.snowGround);
  } else if (/TAXI/.test(id)) {
    rect(ctx, sx - 11, y - 6, 22, 5, '#8a7420');
    rect(ctx, sx - 7, y - 10, 13, 4, '#8a7420');
    rect(ctx, sx - 6, y - 9, 4, 3, '#101828');
    rect(ctx, sx, y - 9, 5, 3, '#101828');
    rect(ctx, sx - 2, y - 12, 4, 2, '#10152a'); // шашечка
    rect(ctx, sx - 9, y - 1, 4, 2, '#0a0c12');
    rect(ctx, sx + 5, y - 1, 4, 2, '#0a0c12');
  } else if (/METRO/.test(id)) {
    rect(ctx, sx - 1, y - 18, 2, 18, '#3a4358');
    rect(ctx, sx - 5, y - 26, 10, 8, '#8a2a2a');
    sign(ctx, sx - 3, y - 25, 'М', '#dfe6e9', 7);
    rect(ctx, sx - 5, y - 27, 10, 1, C.snowGround);
  } else if (/GATE/.test(id)) {
    // служебные ворота (металлические створки)
    rect(ctx, sx - 12, y - 18, 24, 18, '#2a3444');
    rect(ctx, sx - 11, y - 16, 10, 16, '#3a4a5a');
    rect(ctx, sx, y - 16, 10, 16, '#3a4a5a');
    rect(ctx, sx - 1, y - 16, 1, 16, '#0a0e18'); // шов
    rect(ctx, sx - 12, y - 20, 24, 2, '#4a5a6a'); // верхняя балка
    rect(ctx, sx - 12, y - 21, 24, 1, C.snowGround);
  } else if (/RAILING/.test(id)) {
    // ограждение террасы крыши
    rect(ctx, sx - 18, y - 5, 36, 2, '#3a4558');
    rect(ctx, sx - 18, y - 3, 36, 1, '#2a3444');
    for (let gx = sx - 16; gx < sx + 18; gx += 4) rect(ctx, gx, y - 7, 1, 4, '#3a4558');
  } else if (/STASH/.test(id)) {
    // ящик-схрон во дворе
    rect(ctx, sx - 8, y - 10, 16, 10, '#5a3f20');
    rect(ctx, sx - 8, y - 10, 16, 1, '#8a6a40');
    rect(ctx, sx - 1, y - 10, 2, 10, '#3a2a18');
    rect(ctx, sx - 8, y - 11, 16, 1, C.snowGround);
  } else {
    // низкое строение-вход на переднем плане: корпус + дверь + окно + номер дома
    const w = 32;
    const h = 22;
    rect(ctx, sx - w / 2, y - h, w, h, '#1b2340'); // корпус
    rect(ctx, sx - w / 2, y - h, w, 2, '#8a6a40'); // карниз
    rect(ctx, sx - w / 2, y - h, w, 1, C.snowGround); // снег на крыше
    rect(ctx, sx - w / 2 + 3, y - 14, 7, 8, '#2a3350'); // окно
    rect(ctx, sx - w / 2 + 4, y - 13, 3, 4, C.windowLit); // свет в окне
    // номер дома (для заказов)
    const m = /ORDER(\d)/.exec(id);
    if (m) {
      const num = 10 + Number(m[1]) * 7; // дома 17/24/31
      rect(ctx, sx - w / 2 + 12, y - h + 3, 8, 6, '#3a2a20');
      sign(ctx, sx - w / 2 + 13, y - h + 4, String(num), '#dfe6e9', 5);
    }
    // дверь
    rect(ctx, sx - 6, y - 18, 12, 18, '#0a0e18'); // проём
    rect(ctx, sx - 5, y - 17, 10, 17, '#241a10'); // дверь
    rect(ctx, sx - 3, y - 13, 4, 4, C.windowLit); // окошко
    rect(ctx, sx + 3, y - 8, 1, 1, C.lampGlow); // ручка
    rect(ctx, sx - 7, y - 20, 14, 2, '#3a2a20'); // козырёк
    rect(ctx, sx - w / 2, y, w, 1, C.snowGround); // снег у порога
  }
  if (active) marker(ctx, sx, y, time);
}

/** Разбиваемый объект: ящик (дерево) / урна (металл). */
export function drawBreakable(ctx: CanvasRenderingContext2D, x: number, y: number, kind: string): void {
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (kind === 'crate') {
    rect(ctx, sx - 5, sy - 10, 10, 10, '#7a5a30');
    rect(ctx, sx - 5, sy - 10, 10, 1, '#8a6a40');
    rect(ctx, sx - 5, sy - 6, 10, 1, '#5a3f20'); // доски
    rect(ctx, sx - 5, sy - 2, 10, 1, '#5a3f20');
    rect(ctx, sx - 1, sy - 10, 2, 10, '#5a3f20'); // скоба
    rect(ctx, sx - 5, sy - 11, 10, 1, C.snowGround); // снег
  } else {
    rect(ctx, sx - 4, sy - 9, 8, 9, '#4a5a6a');
    rect(ctx, sx - 2, sy - 8, 1, 7, '#3a4a5a'); // рёбра
    rect(ctx, sx + 1, sy - 8, 1, 7, '#3a4a5a');
    rect(ctx, sx - 5, sy - 11, 10, 2, '#5a6a7a'); // крышка
    rect(ctx, sx - 4, sy - 12, 8, 1, C.snowGround);
  }
}

/** Мандарин на снегу (покачивается). */
export function drawMandarin(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const bob = Math.round(Math.sin(time * 3 + x * 0.1));
  const sy = Math.floor(y) + bob;
  rect(ctx, Math.floor(x) - 2, sy - 4, 5, 4, '#ffa502');
  rect(ctx, Math.floor(x) - 2, sy - 1, 5, 1, '#e07b00'); // тень снизу
  rect(ctx, Math.floor(x) - 1, sy - 5, 2, 1, '#1e5a30'); // листик
  rect(ctx, Math.floor(x), sy - 3, 1, 1, '#ffd166'); // блик
}
