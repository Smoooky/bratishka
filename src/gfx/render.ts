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

// ---- Дальний слой (параллакс 0.2) ----

function panelsFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 48, (i, x) => {
    const hgt = 40 + ((i * 37 + 11) % 40);
    rect(ctx, x, HORIZON - hgt, 30, hgt, C.farBuilding);
  });
}

function oldTownFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 46, (i, x) => {
    const hgt = 26 + ((i * 37 + 11) % 24);
    rect(ctx, x, HORIZON - hgt, 30, hgt, C.farBuilding);
    rect(ctx, x - 1, HORIZON - hgt - 3, 32, 3, C.nearBuilding); // фронтон
  });
}

function towersFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 64, (i, x) => {
    const hgt = 68 + ((i * 37 + 11) % 32);
    rect(ctx, x, HORIZON - hgt, 44, hgt, C.farBuilding);
    rect(ctx, x + 20, HORIZON - hgt, 4, hgt - 12, C.skyTop); // «книжка»
  });
}

function riverFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 60, (i, x) => {
    const hgt = 16 + ((i * 37 + 11) % 22);
    rect(ctx, x, 70 - hgt, 40, hgt, C.farBuilding);
    if (i % 2 === 0) rect(ctx, x + 18, 70 - hgt + 4, 3, 3, C.windowDim);
  });
}

function cityLightsFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 36, (i, x) => {
    const hgt = 48 + ((i * 37 + 11) % 40);
    rect(ctx, x, HORIZON - hgt, 24, hgt, C.farBuilding);
    for (let ly = HORIZON - hgt + 3; ly < HORIZON - 3; ly += 7) {
      if (((ly + i) & 1) === 0) rect(ctx, x + 4 + ((i * 5) % 16), ly, 2, 2, C.windowLit);
    }
  });
}

function metroFar(ctx: CanvasRenderingContext2D, camX: number): void {
  band(camX, 0.2, 40, (_i, x) => {
    rect(ctx, x, 32, 12, HORIZON - 32, C.farBuilding);
    rect(ctx, x, 32, 12, 3, C.windowDim);
  });
}

function drawFar(ctx: CanvasRenderingContext2D, camX: number, act: number): void {
  if (act === 2) return metroFar(ctx, camX);
  if (act === 5) return riverFar(ctx, camX);
  if (act === 6) return cityLightsFar(ctx, camX);
  if (act === 3) return oldTownFar(ctx, camX);
  if (act === 4) return towersFar(ctx, camX);
  return panelsFar(ctx, camX);
}

// ---- Средний слой (параллакс 0.55) ----

function cozyMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 0: панельки с гирляндами и тёмными арками дворов
  band(camX, 0.55, 72, (i, x) => {
    const hgt = 56 + ((i * 37 + 11) % 30);
    rect(ctx, x, HORIZON - hgt, 46, hgt, C.midBuilding);
    const rows = Math.max(3, Math.floor((hgt - 10) / 13));
    windows(ctx, x + 4, HORIZON - hgt + 5, 38, hgt - 10, 3, rows, true);
    if ((i & 1) === 0) {
      for (let r = 0; r < rows; r++) {
        rect(ctx, x + 2, HORIZON - hgt + 5 + r * 13, 1, 2, ((r + i) & 1) === 0 ? C.lampGlow : C.box);
      }
    }
    if (i % 3 === 1) rect(ctx, x + 16, HORIZON - 16, 12, 16, C.courierFace); // арка двора
  });
}

function fencesMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 1: глухие заборы, редкие тусклые окна
  band(camX, 0.55, 60, (i, x) => {
    const hgt = 38 + ((i * 29 + 5) % 26);
    rect(ctx, x, HORIZON - hgt, 40, hgt, C.midBuilding);
    if ((i & 1) === 0) {
      rect(ctx, x + 8, HORIZON - hgt + 8, 6, 6, C.windowDim);
      rect(ctx, x + 24, HORIZON - hgt + 8, 6, 6, C.windowDim);
    }
    for (let bx = x; bx < x + 40; bx += 6) rect(ctx, bx, HORIZON - hgt - 2, 3, 2, C.nearBuilding);
  });
}

function arbatMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 3: низкая старинная застройка, лепнина, тёплые витрины
  band(camX, 0.55, 64, (i, x) => {
    const hgt = 40 + ((i * 37 + 11) % 20);
    rect(ctx, x, HORIZON - hgt, 46, hgt, C.midBuilding);
    rect(ctx, x - 2, HORIZON - hgt - 2, 50, 2, C.nearBuilding); // карниз
    rect(ctx, x + 4, HORIZON - 12, 38, 10, C.windowLit); // витрина
    rect(ctx, x + 4, HORIZON - 12, 38, 1, C.box);
    const rows = Math.max(2, Math.floor((hgt - 22) / 10));
    windows(ctx, x + 6, HORIZON - hgt + 6, 34, hgt - 22, 2, rows, true);
  });
}

function towersMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 4: светящиеся высотки-«книжки», поток фар внизу
  band(camX, 0.55, 96, (i, x) => {
    const hgt = 60 + ((i * 37 + 11) % 28);
    rect(ctx, x, HORIZON - hgt, 60, hgt, C.midBuilding);
    rect(ctx, x + 28, HORIZON - hgt, 4, hgt - 10, C.skyTop);
    const rows = Math.max(3, Math.floor((hgt - 8) / 9));
    windows(ctx, x + 6, HORIZON - hgt + 5, 20, hgt - 8, 2, rows, true);
    windows(ctx, x + 34, HORIZON - hgt + 5, 20, hgt - 8, 2, rows, true);
    rect(ctx, x + 2, HORIZON - 4, 2, 2, C.lampGlow); // фары
    rect(ctx, x + 52, HORIZON - 4, 2, 2, C.box);
  });
}

function riverMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 5: тёмная гладь реки, блики, цепочка фонарей набережной
  rect(ctx, 0, 72, 320, HORIZON - 72, C.nearBuilding);
  band(camX, 0.55, 56, (i, x) => {
    if ((i & 1) === 0) rect(ctx, x, 84 + ((i * 13) % 14), 3, 2, C.windowDim);
  });
  band(camX, 0.55, 88, (_i, x) => {
    rect(ctx, x, 96, 2, 12, '#1c2338');
    rect(ctx, x, 94, 2, 2, C.lampGlow);
  });
}

function penthouseMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 6: стеклянное ограждение террасы
  band(camX, 0.55, 120, (_i, x) => {
    rect(ctx, x, 90, 4, HORIZON - 90, C.nearBuilding);
    rect(ctx, x - 2, 90, 8, 2, C.windowDim);
    rect(ctx, x - 2, 88, 8, 1, C.windowLit);
  });
}

function metroMid(ctx: CanvasRenderingContext2D, camX: number): void {
  // акт 2: стена тоннеля с кабельными трассами
  rect(ctx, 0, 40, 320, HORIZON - 40, C.midBuilding);
  band(camX, 0.55, 96, (_i, x) => {
    rect(ctx, x, 44, 4, HORIZON - 44, '#1c2338');
    rect(ctx, x + 1, 48, 2, 22, C.windowDim);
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

function drawGround(ctx: CanvasRenderingContext2D, act: number): void {
  if (act === 2) {
    // платформа метро
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, '#1c2338');
    g.addColorStop(1, C.courierHood);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    for (let x = 0; x < 320; x += 24) rect(ctx, x, HORIZON, 1, 72, C.skyLow);
    rect(ctx, 0, HORIZON + 4, 320, 2, C.lampGlow); // линия безопасности
    return;
  }
  if (act === 6) {
    // терраса крыши
    const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
    g.addColorStop(0, C.nearBuilding);
    g.addColorStop(1, C.farBuilding);
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON, 320, 72);
    rect(ctx, 0, HORIZON, 320, 2, C.midBuilding); // кромка террасы
    return;
  }
  // улица/тротуар
  const g = ctx.createLinearGradient(0, HORIZON, 0, 180);
  g.addColorStop(0, '#2a3348');
  g.addColorStop(1, '#161b28');
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, 320, 72);
  ctx.fillStyle = C.snowGround;
  ctx.fillRect(0, HORIZON, 320, 2);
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
  rect(ctx, bx, 80, 4, HORIZON - 80, C.midBuilding);
  rect(ctx, bx + 70, 80, 4, HORIZON - 80, C.midBuilding);
  rect(ctx, bx - 4, 78, 82, 4, C.midBuilding);
  for (let t = bx - 4; t < bx + 78; t += 6) rect(ctx, t, 74, 3, 4, C.nearBuilding);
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
  drawGround(ctx, act);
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
