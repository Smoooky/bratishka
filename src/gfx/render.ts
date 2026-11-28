/**
 * Пиксельный рендер-слой (без внешних ассетов).
 * Всё рисуется fillRect'ами в палитре ночного города, масштаб «пикселя» = 2px.
 */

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

const P = 2; // масштаб пикселя

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x) * P, Math.floor(y) * P, Math.ceil(w) * P, Math.ceil(h) * P);
}

/** Рисуем персонажа в «пиксельной» сетке; origin = ступни по центру, y вверх отрицательный. */
function body(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  torso: string,
  legColor: string,
  opts: {
    hood?: string;
    face?: string;
    cap?: string;
    helmet?: boolean;
    coat?: boolean;
    shield?: boolean;
    bat?: boolean;
    box?: boolean;
    bob?: number;
    step?: number;
    /** Hit-flash: перекрыть все цвета силуэта (docs/16 §1.3). */
    tint?: string;
  } = {},
): void {
  const step = opts.step ?? 0;
  const bob = opts.bob ?? 0;
  const legSwing = Math.sin(step) * 1.5;
  const tint = opts.tint;
  const col = (c: string): string => tint ?? c;

  // ноги
  px(ctx, -3, -8 + legSwing * -1 + bob, 3, 8, col(legColor));
  px(ctx, 1, -8 + legSwing + bob, 3, 8, col(legColor));

  // короб на спине (слева при взгляде вправо)
  if (opts.box) {
    px(ctx, -w / 2 - 2, -h + 3 + bob, 4, 6, col(C.box));
    px(ctx, -w / 2 - 2, -h + 4 + bob, 4, 1, col(C.strap));
  }

  // торс
  px(ctx, -4, -h + 3 + bob, 8, h - 8, col(torso));
  if (opts.coat) px(ctx, -5, -h + 3 + bob, 10, h - 8, col(torso));

  // голова/капюшон/шлем/кепка
  if (opts.helmet) {
    px(ctx, -3, -h - 4 + bob, 7, 6, col(C.pps));
    px(ctx, -2, -h - 3 + bob, 5, 1, col('#8894c4'));
  } else if (opts.cap) {
    px(ctx, -3, -h - 3 + bob, 7, 3, col(opts.cap));
    px(ctx, -2, -h + 0 + bob, 5, 4, col(C.courierFace ?? '#3a2a20'));
  } else {
    px(ctx, -3, -h - 3 + bob, 6, 5, col(opts.hood ?? torso));
    px(ctx, 1, -h - 1 + bob, 2, 2, col(opts.face ?? '#0a0c12'));
  }

  // щит (перед, справа)
  if (opts.shield) px(ctx, 4, -h + 4 + bob, 2, h - 4, col('#3a4a80'));

  // бита
  if (opts.bat) px(ctx, 5, -h + 5 + bob, 6, 2, col('#7a5a30'));
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, w / 2, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Поза курьера для рендера (docs/16 §2.1). */
export type CourierPose =
  | 'idle'
  | 'walk'
  | 'jab'
  | 'straight'
  | 'lowkick'
  | 'swing'
  | 'jump'
  | 'jumpkick'
  | 'hurt'
  | 'dodge'
  | 'dead';

export function drawCourier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  pose: CourierPose,
  flicker: boolean,
  flash?: string,
): void {
  if (flicker && Math.floor(step * 8) % 2 === 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);

  // смерть — лежит на снегу
  if (pose === 'dead') {
    px(ctx, -8, -4, 16, 4, flash ?? C.courierBody);
    px(ctx, 6, -6, 5, 4, flash ?? C.courierHood);
    ctx.restore();
    return;
  }

  if (pose === 'hurt') ctx.rotate(-0.12); // отшатнулся назад
  if (pose === 'dodge') ctx.translate(-2, 2); // приземистый уклон

  const bob = pose === 'idle' ? Math.sin(step * 0.4) * 0.4 : 0;
  const walkStep = pose === 'walk' ? step : 0;
  body(ctx, 12, 22, C.courierBody, '#0e1526', {
    hood: C.courierHood,
    face: C.courierFace,
    box: true,
    step: walkStep,
    bob,
    tint: flash,
  });

  // руки/ноги/короб по позе — чтобы удар читался, а не «idle»
  const arm = flash ?? '#c8a06a';
  if (pose === 'jab') {
    px(ctx, 4, -14, 7, 2, arm);
  } else if (pose === 'straight') {
    px(ctx, 4, -14, 10, 2, arm);
    px(ctx, 2, -9, 2, 4, flash ?? '#0e1526'); // шаг вперёд
  } else if (pose === 'lowkick') {
    px(ctx, 3, -6, 10, 2, flash ?? '#0e1526');
  } else if (pose === 'swing') {
    px(ctx, 2, -17, 11, 3, flash ?? C.box);
    px(ctx, 1, -14, 2, 3, flash ?? C.courierBody);
  } else if (pose === 'jumpkick') {
    px(ctx, 2, -8, 10, 2, flash ?? '#0e1526');
  } else if (pose === 'hurt') {
    px(ctx, -7, -16, 4, 2, arm);
  } else if (pose === 'jump') {
    px(ctx, -2, -6, 6, 2, flash ?? '#0e1526'); // поджатые ноги
  }
  ctx.restore();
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
): void {
  if (knockedDown) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    px(ctx, -6, -4, 12, 4, flash ?? (type === 'PPS' ? C.pps : C.gopnik));
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const bob = hitstun ? 0 : 0;
  const tint = flash;
  if (type === 'PPS') {
    body(ctx, 12, 22, C.pps, '#1a2340', { helmet: true, shield: true, step, bob, tint });
  } else if (type === 'DRUNK') {
    const wob = Math.sin(step * 1.7) * 1.2;
    ctx.translate(wob, 0);
    body(ctx, 12, 22, C.drunk, '#241a2a', { step, bob, tint });
    px(ctx, 4, -16, 3, 4, tint ?? '#8a7a4a'); // бутылка
  } else if (type === 'PICKPOCKET') {
    body(ctx, 10, 20, C.pickpocket, '#1a2230', { hood: '#16202e', face: '#05070d', step, bob, tint });
  } else if (type === 'COLLECTOR') {
    body(ctx, 12, 22, C.collector, '#241c16', { coat: true, step, bob, tint });
  } else if (type === 'BRIGADIER') {
    body(ctx, 14, 24, C.brigadier, '#2a2010', { bat: true, step, bob, tint });
  } else {
    // GOPNIK
    body(ctx, 12, 22, C.gopnik, '#2a1717', { cap: '#3a2020', face: '#1a0e0e', step, bob, tint });
  }
  // телеграф: поднятый кулак/дубинка + красный маркер (docs/16 §3, §9)
  if (telegraph) {
    px(ctx, 4, -17, 4, 3, tint ?? '#3a2020');
    px(ctx, -6, -27, 12, 2, '#ff4757');
  }
  ctx.restore();
}

export function drawCivilian(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  variant: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  body(ctx, 12, 20, variant % 2 === 0 ? C.civA : C.civB, '#2a3240', { cap: '#3a4558', step, bob: 0 });
  ctx.restore();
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
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const enraged = type === 'BOSS_BERGMAN' && phase === 2; // снял пиджак
  const color = flash ?? (type === 'BOSS_BERGMAN' ? (enraged ? '#5a2a3a' : C.bossBergman) : type === 'BOSS_COLLECTOR' ? C.bossCollector : C.bossDefault);
  const h = 28;
  // корпус крупный
  px(ctx, -6, -h + 4, 13, h - 6, color);
  px(ctx, -5, -h + 0, 11, 6, flash ?? '#141018');
  // голова
  px(ctx, -4, -h - 4, 8, 6, flash ?? '#16121c');
  // галстук у Бергмана (в фазе 2 сорван)
  if (type === 'BOSS_BERGMAN' && !enraged && !flash) px(ctx, -1, -h + 4, 3, 6, '#c0392b');
  if (enraged && !flash) px(ctx, -6, -h + 4, 2, 8, '#8a6a50'); // закатанный рукав
  if (telegraph) px(ctx, -7, -h - 8, 15, 2, '#ff4757');
  ctx.restore();
}

const HORIZON = 108; // линия горизонта: здания и улица стыкуются здесь

/** Спрайт-достопримечательность из ActConfig.buildings (структурно совместимо с content/acts). */
export interface BuildingSprite {
  x: number;
  sprite: string;
  hasChristmasTree?: boolean;
}

/** 1×-примитив фона (масштаб канваса 320×180, как в старом layer/drawBackground; персонажи — через px() с P=2). */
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
  const off = camX * factor;
  const first = Math.floor(off / spacing) - 1;
  const count = Math.ceil(320 / spacing) + 2;
  for (let i = first; i < first + count; i++) draw(i, i * spacing - off);
}

/** Сетка окон здания. */
function windows(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  lit: boolean,
): void {
  const gapX = (w - cols * 4) / (cols + 1);
  const gapY = (h - rows * 5) / (rows + 1);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      rect(ctx, x + gapX + c * (4 + gapX), y + gapY + r * (5 + gapY), 4, 5, lit ? C.windowLit : C.windowDim);
    }
  }
}

/** Текстовая вывеска (пиксельный моноширинный шрифт). */
function sign(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, size = 6): void {
  ctx.save();
  ctx.font = `${size}px monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.fillText(text, Math.floor(x), Math.floor(y));
  ctx.restore();
}

/** Наряженная ёлка (тёмная хвоя + тёплые огни). */
function tree(ctx: CanvasRenderingContext2D, x: number, baseY: number): void {
  rect(ctx, x - 1, baseY - 2, 2, 2, '#7a5a30');
  rect(ctx, x - 5, baseY - 7, 10, 3, '#16202e');
  rect(ctx, x - 4, baseY - 10, 8, 3, '#16202e');
  rect(ctx, x - 3, baseY - 13, 6, 3, '#16202e');
  rect(ctx, x - 1, baseY - 9, 1, 1, C.lampGlow);
  rect(ctx, x, baseY - 12, 1, 1, C.box);
}

/** Полосатый козырёк павильона. */
function awning(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  for (let i = 0; i < w; i += 4) rect(ctx, x + i, y, 4, 3, i % 8 === 0 ? C.box : C.boxEdge);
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

/** Оттенки фасадов (вариативность стены улицы). */
const FACADES = ['#1b2340', '#1e2748', '#182036', '#212a4a'] as const;
const FAR_SHADES = ['#0d1326', '#0f152b', '#0b1122'] as const;

/** Панелька: силуэт + окна + опциональная гирлянда. */
function panelHouse(ctx: CanvasRenderingContext2D, x: number, w: number, h: number, garland: boolean): void {
  rect(ctx, x, HORIZON - h, w, h, C.midBuilding);
  const cols = Math.max(2, Math.floor(w / 11));
  const rows = Math.max(3, Math.floor((h - 10) / 13));
  windows(ctx, x + 3, HORIZON - h + 5, w - 6, h - 10, cols, rows, true);
  if (garland) {
    for (let r = 0; r < rows; r++) {
      rect(ctx, x + 2, HORIZON - h + 5 + r * 13, 1, 2, ((r + x) & 1) === 0 ? C.lampGlow : C.box);
    }
  }
}

/** Прорисовка одной достопримечательности по типу спрайта (ActConfig.buildings). */
function landmark(ctx: CanvasRenderingContext2D, x: number, sprite: string, hasTree: boolean): void {
  switch (sprite) {
    case 'shop_chaikhana': {
      rect(ctx, x, HORIZON - 24, 44, 24, C.nearBuilding);
      awning(ctx, x, HORIZON - 18, 44);
      rect(ctx, x + 4, HORIZON - 11, 14, 8, C.windowDim);
      rect(ctx, x + 24, HORIZON - 11, 16, 8, C.windowLit);
      sign(ctx, x + 5, HORIZON - 24, 'ЧАЙХАНА', C.box);
      if (hasTree) tree(ctx, x + 50, HORIZON);
      break;
    }
    case 'shop_pawnshop': {
      rect(ctx, x, HORIZON - 28, 44, 28, C.midBuilding);
      sign(ctx, x + 4, HORIZON - 28, 'ЛОМБАРД', C.boxEdge);
      for (let wy = HORIZON - 19; wy < HORIZON - 5; wy += 7) {
        rect(ctx, x + 4, wy, 36, 4, C.windowDim);
        for (let wx = x + 6; wx < x + 38; wx += 5) rect(ctx, wx, wy, 1, 4, C.midBuilding);
      }
      if (hasTree) tree(ctx, x - 8, HORIZON);
      break;
    }
    case 'panel_house': {
      panelHouse(ctx, x, 40, 70, hasTree);
      break;
    }
    case 'metro_entrance': {
      rect(ctx, x, HORIZON - 18, 38, 18, C.midBuilding);
      rect(ctx, x + 5, HORIZON - 12, 28, 12, C.courierFace);
      sign(ctx, x + 13, HORIZON - 18, 'М', '#c0392b', 8);
      if (hasTree) tree(ctx, x + 42, HORIZON);
      break;
    }
    default: {
      panelHouse(ctx, x, 40, 64, hasTree);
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
function farBuilding(ctx: CanvasRenderingContext2D, i: number, x: number, act: number): void {
  const p = FAR_PARAMS[act] ?? FAR_PARAMS[0];
  const r = hash(i * 13 + act * 977);
  const w = 16 + Math.floor(hash(i * 7 + 3) * 22); // 16..38 — разная ширина
  const hgt = p.base + Math.floor(r * p.range);
  const col = FAR_SHADES[Math.floor(hash(i * 5 + 11) * FAR_SHADES.length)];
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

  // редкие тёплые окна — стабильные по (здание, ряд)
  for (let wy = HORIZON - hgt + 4; wy < HORIZON - 6; wy += 8) {
    for (let wx = x + 3; wx < x + w - 3; wx += 7) {
      const lit = hash(i * 131 + wy * 7 + wx);
      if (lit < 1 / p.litEvery / 3) rect(ctx, wx, wy, 2, 3, C.windowLit);
      else if (lit < 0.5) rect(ctx, wx, wy, 2, 3, C.windowDim);
    }
  }
}

function skylineFar(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  // две полосы с разным шагом — композитный нерегулярный силуэт без периодики
  band(camX, 0.2, 30, (i, x) => farBuilding(ctx, i, x, act));
  band(camX, 0.16, 53, (i, x) => {
    if (hash(i * 3 + 7) < 0.45) return; // пропуски — «провалы» между кварталами
    const hgt = 20 + Math.floor(hash(i * 11 + 5) * 26);
    rect(ctx, x, HORIZON - hgt, 12 + Math.floor(hash(i * 13 + 1) * 10), hgt, C.skyLow);
  });
}

function riverFar(ctx: CanvasRenderingContext2D, camX: number): void {
  // дальний берег: Сити — плотные башни с огнями, отражение в воде
  band(camX, 0.2, 34, (i, x) => {
    if (hash(i * 7 + 3) < 0.15) return;
    const hgt = 20 + Math.floor(hash(i * 13 + 11) * 36);
    const w = 14 + Math.floor(hash(i * 5 + 1) * 16);
    rect(ctx, x, 70 - hgt, w, hgt, ['#0d1326', '#0f152b', '#111830'][i % 3]);
    for (let ly = 70 - hgt + 3; ly < 66; ly += 5) {
      for (let lx = x + 2; lx < x + w - 2; lx += 5) {
        if (hash(i * 41 + ly * 3 + lx) < 0.28) rect(ctx, lx, ly, 2, 2, C.windowLit);
      }
    }
    // отражение башни в воде — тусклый столбик под ней
    rect(ctx, x + 2, 72, Math.max(3, w - 6), 3 + Math.floor(hgt * 0.2), 'rgba(20,28,52,0.6)');
  });
}

function metroFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 40, (i, x) => {
    const w = 10 + Math.floor(hash(i * 7 + 1) * 6);
    rect(ctx, x, 32, w, HORIZON - 32, i % 2 === 0 ? C.farBuilding : '#0f152b');
    rect(ctx, x, 32, w, 3, C.windowDim);
  });
}

function drawFar(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  if (act === 2) return metroFar(ctx, camX);
  if (act === 5) return riverFar(ctx, camX);
  return skylineFar(ctx, camX, act);
}

// ---- Средний слой (параллакс 0.55): вариативная застройка ----

function cozyMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 0: жилые кварталы — разная ширина/высота, подъезды, арки, гирлянды
  band(camX, 0.55, 66, (i, x) => {
    const w = 40 + Math.floor(hash(i * 7 + 1) * 18);
    const hgt = 50 + Math.floor(hash(i * 13 + 5) * 34);
    rect(ctx, x, HORIZON - hgt, w, hgt, i % 2 === 0 ? C.midBuilding : '#182036');
    const cols = 2 + Math.floor(hash(i * 3 + 2) * 3);
    const rows = Math.max(3, Math.floor((hgt - 14) / 12));
    // окна: часть тёплых, часть тёмных — стабильно по seed
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wx = x + 5 + c * ((w - 10) / cols);
        const wy = HORIZON - hgt + 6 + r * 12;
        const lit = hash(i * 211 + c * 17 + r * 31);
        rect(ctx, wx, wy, 4, 5, lit < 0.45 ? C.windowLit : C.windowDim);
      }
    }
    // подъезд / арка двора / спутниковая тарелка
    const feat = hash(i * 19 + 7);
    if (feat < 0.25) {
      rect(ctx, x + Math.floor(w / 2) - 5, HORIZON - 14, 10, 14, C.courierFace); // арка
      rect(ctx, x + Math.floor(w / 2) - 5, HORIZON - 14, 10, 1, C.nearBuilding);
    } else if (feat < 0.45) {
      rect(ctx, x + 4, HORIZON - 10, 6, 10, '#10152a'); // подъезд
      rect(ctx, x + 5, HORIZON - 8, 2, 2, C.lampGlow); // лампочка подъезда
    }
    if (hash(i * 23 + 3) < 0.3) rect(ctx, x + w - 8, HORIZON - hgt - 3, 4, 3, C.nearBuilding); // тарелка
    if (i % 2 === 0) {
      // гирлянда по фасаду
      for (let gy = HORIZON - hgt + 4; gy < HORIZON - 8; gy += 12) {
        rect(ctx, x + 1, gy, 1, 2, (gy & 8) === 0 ? C.lampGlow : C.box);
      }
    }
  });
}

function fencesMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 1: глухие заборы с колючкой, редкие дома, гаражи
  band(camX, 0.55, 58, (i, x) => {
    const r = hash(i * 13 + 3);
    if (r < 0.35) {
      // гаражный ряд
      for (let g = 0; g < 3; g++) {
        rect(ctx, x + g * 14, HORIZON - 14, 12, 14, g % 2 === 0 ? C.midBuilding : '#182036');
        rect(ctx, x + g * 14 + 2, HORIZON - 10, 8, 10, '#10152a');
      }
      return;
    }
    const hgt = 34 + Math.floor(r * 28);
    rect(ctx, x, HORIZON - hgt, 38, hgt, i % 2 === 0 ? C.midBuilding : '#161d33');
    if (hash(i * 7 + 5) < 0.5) {
      rect(ctx, x + 7, HORIZON - hgt + 7, 5, 5, C.windowDim);
      rect(ctx, x + 22, HORIZON - hgt + 7, 5, 5, hash(i * 29) < 0.3 ? C.windowLit : C.windowDim);
    }
    // забор с «колючкой»
    for (let bx = x; bx < x + 38; bx += 5) rect(ctx, bx, HORIZON - hgt - 2, 2, 2, C.nearBuilding);
  });
}

function arbatMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 3: старинные фасады — карнизы, фронтоны, тёплые витрины
  band(camX, 0.55, 62, (i, x) => {
    const w = 38 + Math.floor(hash(i * 7 + 1) * 16);
    const hgt = 36 + Math.floor(hash(i * 13 + 5) * 22);
    rect(ctx, x, HORIZON - hgt, w, hgt, i % 3 === 0 ? '#20182c' : C.midBuilding);
    rect(ctx, x - 2, HORIZON - hgt - 2, w + 4, 2, C.nearBuilding); // карниз
    if (hash(i * 11 + 3) < 0.4) rect(ctx, x + Math.floor(w / 2) - 4, HORIZON - hgt - 6, 8, 4, C.nearBuilding); // фронтон
    // витрина с тёплым светом
    rect(ctx, x + 4, HORIZON - 12, w - 8, 10, hash(i * 17) < 0.7 ? C.windowLit : C.windowDim);
    rect(ctx, x + 4, HORIZON - 12, w - 8, 1, C.box);
    // окна верхних этажей
    const rows = Math.max(1, Math.floor((hgt - 20) / 10));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 2 + (i % 2); c++) {
        const lit = hash(i * 31 + r * 7 + c * 13);
        rect(ctx, x + 6 + c * 12, HORIZON - hgt + 5 + r * 10, 4, 5, lit < 0.5 ? C.windowLit : C.windowDim);
      }
    }
  });
}

function towersMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 4: высотки-«книжки» разной ширины, море окон, фары внизу
  band(camX, 0.55, 88, (i, x) => {
    const w = 50 + Math.floor(hash(i * 7 + 1) * 24);
    const hgt = 56 + Math.floor(hash(i * 13 + 5) * 32);
    rect(ctx, x, HORIZON - hgt, w, hgt, i % 2 === 0 ? C.midBuilding : '#182036');
    rect(ctx, x + Math.floor(w / 2) - 2, HORIZON - hgt, 4, hgt - 10, C.skyTop); // разрез «книжки»
    const rows = Math.max(4, Math.floor((hgt - 8) / 8));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < Math.floor(w / 9); c++) {
        if (Math.abs(x + 6 + c * 8 - (x + Math.floor(w / 2))) < 5) continue; // разрез
        const lit = hash(i * 97 + r * 13 + c * 7);
        if (lit < 0.55) rect(ctx, x + 6 + c * 8, HORIZON - hgt + 4 + r * 8, 3, 4, lit < 0.4 ? C.windowLit : C.windowDim);
      }
    }
    // фары/задние огни потока внизу
    if (hash(i * 3 + 1) < 0.6) rect(ctx, x + 2, HORIZON - 4, 2, 2, C.lampGlow);
    if (hash(i * 5 + 2) < 0.6) rect(ctx, x + w - 6, HORIZON - 4, 2, 2, '#c0392b');
  });
}

function riverMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 5: вода — градиент + рябь + блики от огней берега
  const g = ctx.createLinearGradient(0, 70, 0, HORIZON);
  g.addColorStop(0, '#141c34');
  g.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 70, 320, HORIZON - 70);
  band(camX, 0.55, 24, (i, x) => {
    // рябь: горизонтальные штрихи разной длины/яркости
    const r = hash(i * 13 + 7);
    if (r < 0.62) {
      const wy = 74 + Math.floor(r * 30);
      const col = r < 0.14 ? C.windowLit : r < 0.34 ? '#2a3a5e' : '#1a2440';
      rect(ctx, x, wy, 3 + Math.floor(r * 14), 1, col);
    }
  });
  band(camX, 0.55, 88, (i, x) => {
    // фонари набережной (этот берег) + их отражение в воде
    rect(ctx, x, 96, 2, 12, '#1c2338');
    rect(ctx, x, 94, 2, 2, C.lampGlow);
    rect(ctx, x, 100, 1, 6, 'rgba(255,184,77,0.35)');
    if (hash(i * 3) < 0.4) rect(ctx, x - 6, 100, 4, 8, '#182036');
  });
}

function penthouseMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 6: стеклянное ограждение террасы с перепадами
  band(camX, 0.55, 120, (i, x) => {
    rect(ctx, x, 90, 4, HORIZON - 90, C.nearBuilding);
    rect(ctx, x - 2, 90, 8, 2, C.windowDim);
    rect(ctx, x - 2, 88, 8, 1, C.windowLit);
    if (hash(i * 7) < 0.4) rect(ctx, x + 30, 96, 14, HORIZON - 96, '#10152a'); // кадка с ёлкой
  });
}

function metroMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 2: стена тоннеля — панели, арки свода, кабели, трубы, светильники
  rect(ctx, 0, 40, 320, HORIZON - 40, C.midBuilding);
  // чередующиеся панели стены (мировые, 48px)
  band(camX, 0.55, 48, (i, x) => {
    if (i % 2 === 0) rect(ctx, x, 40, 48, HORIZON - 40, '#161e38');
    rect(ctx, x, 40, 1, HORIZON - 40, '#0e1428'); // шов
  });
  // арки свода каждые ~120px (мировые)
  band(camX, 0.55, 120, (_i, x) => {
    rect(ctx, x, 40, 8, 6, '#10152a');
    rect(ctx, x + 8, 46, 4, 4, '#10152a');
    rect(ctx, x - 4, 46, 4, 4, '#10152a');
  });
  band(camX, 0.55, 96, (i, x) => {
    rect(ctx, x, 44, 4, HORIZON - 44, '#2a3454');
    rect(ctx, x + 1, 48, 2, 22, C.windowDim);
    if (hash(i * 7) < 0.5) rect(ctx, x + 30, 60, 26, 2, '#10152a'); // труба
    if (hash(i * 11) < 0.4) rect(ctx, x + 40, 70, 8, 6, '#10152a'); // щиток
    if (hash(i * 13) < 0.3) rect(ctx, x + 20, 78, 10, 14, '#182036'); // дверь в тоннель
    if (hash(i * 17) < 0.35) {
      rect(ctx, x + 8, 58, 12, 16, '#1c2440'); // рекламный щит
      rect(ctx, x + 9, 59, 10, 6, hash(i * 19) < 0.5 ? '#3a4a7a' : '#5a3a4a');
    }
  });
  // тусклые светильники под сводом
  band(camX, 0.55, 64, (i, x) => {
    rect(ctx, x, 46, 6, 2, hash(i * 3) < 0.7 ? C.lampGlow : C.windowDim);
    rect(ctx, x + 1, 48, 4, 5, 'rgba(255,184,77,0.12)'); // конус света
  });
}

function drawMid(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  if (act === 2) return metroMid(ctx, camX);
  if (act === 5) return riverMid(ctx, camX);
  if (act === 6) return penthouseMid(ctx, camX);
  if (act === 1) return fencesMid(ctx, camX);
  if (act === 3) return arbatMid(ctx, camX);
  if (act === 4) return towersMid(ctx, camX);
  return cozyMid(ctx, camX);
}

// ---- Земля / пол (горизонт 108 → низ экрана) ----

function drawGround(ctx: CanvasRenderingContext2D, act: number, camX: number): void {
  if (act === 2) {
    // платформа метро
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, '#1c2338');
    g.addColorStop(1, C.courierHood);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    // швы плитки — по мировым координатам, не «плывут»
    for (let wx = Math.floor(camX / 24) * 24; wx < camX + 344; wx += 24) {
      rect(ctx, wx - camX, HORIZON, 1, 72, C.skyLow);
    }
    rect(ctx, 0, HORIZON + 4, 320, 2, C.lampGlow); // линия безопасности
    return;
  }
  if (act === 6) {
    // терраса крыши: плиты + кромка
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, C.nearBuilding);
    g.addColorStop(1, C.farBuilding);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    rect(ctx, 0, HORIZON, 320, 2, C.midBuilding); // кромка террасы
    for (let wx = Math.floor(camX / 32) * 32; wx < camX + 352; wx += 32) {
      rect(ctx, wx - camX, HORIZON + 2, 1, 70, '#141a2e');
    }
    return;
  }
  // улица/тротуар
  const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
  g.addColorStop(0, '#2a3348');
  g.addColorStop(1, '#161b28');
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, 320, 72);
  // кромка тротуара: рваный снег по мировым координатам (не сплошная линейка)
  for (let wx = Math.floor(camX / 8) * 8; wx < camX + 328; wx += 8) {
    const r = hash(wx * 3 + 7);
    if (r < 0.78) rect(ctx, wx - camX, HORIZON, 8, r < 0.4 ? 2 : 1, r < 0.5 ? C.snowGround : '#aab6c2');
  }

  // проезжая часть Акта IV (верхняя полоса y<132): асфальт темнее + разметка
  if (act === 4) {
    rect(ctx, 0, HORIZON + 2, 320, 20, '#12161f');
    for (let wx = Math.floor(camX / 26) * 26; wx < camX + 346; wx += 26) {
      rect(ctx, wx - camX, HORIZON + 11, 10, 1, '#3a4358'); // прерывистая разметка
    }
    rect(ctx, 0, HORIZON + 21, 320, 1, '#3a4358'); // бордюр
  }

  // швы тротуарной плитки (мировые) + сугробы у домов + затёртый снег
  for (let wx = Math.floor(camX / 32) * 32; wx < camX + 352; wx += 32) {
    const sx = wx - camX;
    rect(ctx, sx, act === 4 ? HORIZON + 22 : HORIZON + 2, 1, act === 4 ? 50 : 70, 'rgba(10,14,24,0.6)');
  }
  // пятна затёртого снега/грязи в плоскости ходьбы — оживляют низ кадра
  for (let wx = Math.floor(camX / 26) * 26; wx < camX + 346; wx += 26) {
    const i = Math.floor(wx / 26);
    const r = hash(i * 11 + act * 7);
    if (r < 0.4) {
      const sx = wx - camX + Math.floor(r * 40);
      const sy = HORIZON + 14 + Math.floor(hash(i * 5) * 48);
      rect(ctx, sx, sy, 3 + Math.floor(r * 10), 2, r < 0.15 ? '#3a4358' : '#232c40');
    }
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

function escalator(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (let s = 0; s < 10; s++) rect(ctx, x + s * 4, y - s * 3, 4, 3, C.nearBuilding);
}

function metroLandmarks(ctx: CanvasRenderingContext2D, camX: number): void {
  for (let wx = 80; wx < 4200; wx += 160) {
    const sx = wx - camX;
    if (sx < -20 || sx > 320) continue;
    rect(ctx, sx, 40, 10, HORIZON - 40, C.nearBuilding);
    rect(ctx, sx - 2, 40, 14, 3, C.windowDim);
    sign(ctx, sx + 1, 46, 'М', '#c0392b', 6);
  }
  const ex1 = 450 - camX;
  if (ex1 > -60 && ex1 < 320) escalator(ctx, ex1, 100);
  const ex2 = 3950 - camX;
  if (ex2 > -60 && ex2 < 320) escalator(ctx, ex2, 100);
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
    rect(ctx, t, 76, 2, 2, C.lampGlow);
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
    rect(ctx, fx - 6, fy, 4, 1, C.lampGlow);
    rect(ctx, fx + 3, fy, 4, 1, C.lampGlow);
    rect(ctx, fx, fy - 6, 1, 4, C.lampGlow);
    rect(ctx, fx, fy + 3, 1, 4, C.lampGlow);
    rect(ctx, fx - 2, fy - 2, 1, 1, C.box);
    rect(ctx, fx + 2, fy + 2, 1, 1, C.box);
  }
}

function drawLandmarks(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  buildings: readonly BuildingSprite[] | undefined,
): void {
  if (buildings && buildings.length > 0) {
    for (const b of buildings) {
      const x = b.x - camX; // 1× слой — совпадает с мировыми координатами уровня
      if (x < -64 || x > 320) continue;
      landmark(ctx, x, b.sprite, b.hasChristmasTree ?? false);
    }
    return;
  }
  if (act === 2) metroLandmarks(ctx, camX);
  else if (act === 5) bridge(ctx, camX);
  else if (act === 6) fireworks(ctx);
}

// ---- Стена улицы (1× слой): дома между лэндмарками, всё из seed ----

/** Дом уличной стены: фасад/окна/вход — детерминированы мировым x слота. */
function streetHouse(ctx: CanvasRenderingContext2D, wx: number, sx: number, act: number): void {
  const r = hash(wx * 3 + act * 71);
  const w = 40 + Math.floor(hash(wx + 3) * 18);
  const hgt = 28 + Math.floor(r * 26);
  const col = FACADES[Math.floor(hash(wx + 7) * FACADES.length)];
  rect(ctx, sx, HORIZON - hgt, w, hgt, col);
  // снежная шапка крыши
  rect(ctx, sx, HORIZON - hgt, w, 2, C.snowGround);
  // окна: 1–2 ряда, тёплые/тёмные из seed
  const rows = hgt > 42 ? 2 : 1;
  const cols = 2 + Math.floor(hash(wx + 11) * 3);
  for (let rr = 0; rr < rows; rr++) {
    for (let c = 0; c < cols; c++) {
      const lx = sx + 5 + c * ((w - 12) / Math.max(1, cols - 1)) - 2;
      const ly = HORIZON - hgt + 6 + rr * 11;
      const lit = hash(wx * 17 + rr * 5 + c * 13);
      rect(ctx, lx, ly, 4, 5, lit < 0.4 ? C.windowLit : C.windowDim);
      if (lit >= 0.4 && lit < 0.5) rect(ctx, lx, ly, 4, 1, C.box); // тёплая рама
    }
  }
  // низ: дверь / витрина / арка
  const feat = hash(wx * 7 + 19);
  if (feat < 0.3) {
    rect(ctx, sx + 4, HORIZON - 9, 6, 9, '#10152a'); // дверь
    rect(ctx, sx + 5, HORIZON - 7, 1, 1, C.lampGlow); // глазок
  } else if (feat < 0.55) {
    rect(ctx, sx + 3, HORIZON - 10, w - 6, 8, hash(wx * 23) < 0.6 ? C.windowLit : C.windowDim); // витрина
    rect(ctx, sx + 3, HORIZON - 10, w - 6, 1, act === 3 ? '#c0392b' : C.box);
  } else if (feat < 0.7) {
    rect(ctx, sx + Math.floor(w / 2) - 5, HORIZON - 13, 10, 13, C.courierFace); // арка
  }
  // акт 0: гирлянда по карнизу; акт 1: колючка на цоколе
  if (act === 0 && hash(wx * 29) < 0.5) {
    for (let gx = sx + 2; gx < sx + w - 2; gx += 4) {
      rect(ctx, gx, HORIZON - hgt + 2, 1, 1, (gx & 4) === 0 ? C.lampGlow : '#c0392b');
    }
  }
}

/** Сплошная уличная стена между лэндмарками (только уличные акты). */
function drawStreetWall(
  ctx: CanvasRenderingContext2D,
  camX: number,
  act: number,
  buildings: readonly BuildingSprite[] | undefined,
): void {
  if (act === 2 || act === 5 || act === 6) return;
  const SLOT = 56;
  for (let wx = Math.floor((camX - 64) / SLOT) * SLOT; wx < camX + 384; wx += SLOT) {
    // не перекрывать лэндмарки конфига
    const clash = buildings?.some((b) => wx + SLOT > b.x - 10 && wx < b.x + 58);
    if (clash) continue;
    // редкие пропуски — проулки/дворы
    if (hash(wx * 3 + act) < 0.15) continue;
    streetHouse(ctx, wx, wx - camX, act);
  }
}

function drawMoon(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = C.moon;
  ctx.beginPath();
  ctx.arc(270, 24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.skyTop;
  ctx.beginPath();
  ctx.arc(274, 22, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawSky(ctx: CanvasRenderingContext2D, act: number): void {
  if (act === 2) {
    // подземелье: тёмный свод без неба и луны
    const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, C.courierFace);
    g.addColorStop(1, C.farBuilding);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, HORIZON);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
  g.addColorStop(0, C.skyTop);
  g.addColorStop(1, C.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 320, HORIZON);
  drawMoon(ctx);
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
  drawMid(ctx, camX, act);
  drawGround(ctx, act, camX);
  drawStreetWall(ctx, camX, act, buildings);
  drawLandmarks(ctx, camX, act, buildings);
}

/** Совместимый экспорт: старый вызов drawBackground(ctx, camX) рисует акт 0; actId — опционально. */
export function drawBackground(ctx: CanvasRenderingContext2D, camX: number, actId = 0): void {
  drawActBackground(ctx, camX, actId);
}

export function drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#1c2338';
  ctx.fillRect(x - 1, y - 20, 2, 20);
  ctx.fillStyle = C.lampGlow;
  ctx.beginPath();
  ctx.arc(x, y - 20, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,184,77,0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 16, 8, 0, 0, Math.PI * 2);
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

function parkedCar(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  const bodyCol = ['#3a2a2a', '#2a3a4a', '#33333a'][Math.floor(hash(seed) * 3)];
  rect(ctx, x, y - 6, 22, 5, bodyCol);
  rect(ctx, x + 4, y - 10, 13, 4, bodyCol);
  rect(ctx, x + 5, y - 9, 4, 3, '#101828'); // стёкла
  rect(ctx, x + 11, y - 9, 5, 3, '#101828');
  rect(ctx, x + 4, y - 11, 13, 1, C.snowGround); // снег на крыше
  rect(ctx, x + 2, y - 1, 4, 2, '#0a0c12'); // колёса
  rect(ctx, x + 16, y - 1, 4, 2, '#0a0c12');
  rect(ctx, x + 21, y - 5, 1, 2, '#7a2a20'); // габарит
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

/**
 * Уличные предметы акта: фонари + детерминированные пропсы по слотам.
 * Рисуется ДО сущностей (предметы — за плоскостью ходьбы).
 */
export function drawProps(ctx: CanvasRenderingContext2D, camX: number, act: number, length: number): void {
  // фонари с вариацией высоты
  for (let wx = 140; wx < length; wx += 260) {
    const sx = wx - camX;
    if (sx < -24 || sx > 344) continue;
    drawLamp(ctx, sx, 130 - (hash(wx) < 0.3 ? 2 : 0));
  }

  const SLOT = 90;
  for (let wx = Math.floor((camX - 40) / SLOT) * SLOT; wx < camX + 360; wx += SLOT) {
    if (wx < 0 || wx > length) continue;
    const i = Math.floor(wx / SLOT);
    const r = hash(i * 17 + act * 53);
    const sx = wx - camX + Math.floor(hash(i * 5 + 1) * 34);
    const y = 122;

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
    if (act === 4 && r < 0.22) {
      parkedCar(ctx, sx, 126, i); // припаркованные у бордюра
      continue;
    }
    if (r < 0.14) bench(ctx, sx, y);
    else if (r < 0.26) streetBin(ctx, sx, y);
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

/** Метка-ромбик над интерактивом (пульс). */
function marker(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const p = 0.5 + 0.5 * Math.sin(time * 4);
  ctx.globalAlpha = 0.55 + 0.45 * p;
  ctx.fillStyle = C.windowLit;
  const my = Math.floor(y - 26 - p * 2);
  ctx.fillRect(x - 1, my, 2, 2);
  ctx.fillRect(x - 2, my + 1, 4, 2);
  ctx.fillRect(x - 1, my + 3, 2, 2);
  ctx.globalAlpha = 1;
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
  } else {
    // дверь с тёплым светом и венком
    rect(ctx, sx - 5, y - 16, 10, 16, '#10152a');
    rect(ctx, sx - 4, y - 15, 8, 14, '#241a10');
    rect(ctx, sx - 3, y - 13, 6, 4, C.windowLit); // свет в окошке
    rect(ctx, sx + 2, y - 7, 1, 1, C.lampGlow); // ручка
    // венок
    rect(ctx, sx - 1, y - 12, 2, 1, '#1e5a30');
    rect(ctx, sx - 2, y - 11, 1, 1, '#1e5a30');
    rect(ctx, sx + 1, y - 11, 1, 1, '#1e5a30');
    rect(ctx, sx - 1, y - 11, 1, 1, '#c0392b');
    // коврик снега у порога
    rect(ctx, sx - 5, y, 10, 1, C.snowGround);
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
