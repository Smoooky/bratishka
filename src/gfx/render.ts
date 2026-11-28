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
  } = {},
): void {
  const step = opts.step ?? 0;
  const bob = opts.bob ?? 0;
  const legSwing = Math.sin(step) * 1.5;

  // ноги
  px(ctx, -3, -8 + legSwing * -1 + bob, 3, 8, legColor);
  px(ctx, 1, -8 + legSwing + bob, 3, 8, legColor);

  // короб на спине (слева при взгляде вправо)
  if (opts.box) {
    px(ctx, -w / 2 - 2, -h + 3 + bob, 4, 6, C.box);
    px(ctx, -w / 2 - 2, -h + 4 + bob, 4, 1, C.strap);
  }

  // торс
  px(ctx, -4, -h + 3 + bob, 8, h - 8, torso);
  if (opts.coat) px(ctx, -5, -h + 3 + bob, 10, h - 8, torso);

  // голова/капюшон/шлем/кепка
  if (opts.helmet) {
    px(ctx, -3, -h - 4 + bob, 7, 6, C.pps);
    px(ctx, -2, -h - 3 + bob, 5, 1, '#8894c4');
  } else if (opts.cap) {
    px(ctx, -3, -h - 3 + bob, 7, 3, opts.cap);
    px(ctx, -2, -h + 0 + bob, 5, 4, C.courierFace ?? '#3a2a20');
  } else {
    px(ctx, -3, -h - 3 + bob, 6, 5, opts.hood ?? torso);
    px(ctx, 1, -h - 1 + bob, 2, 2, opts.face ?? '#0a0c12');
  }

  // щит (перед, справа)
  if (opts.shield) px(ctx, 4, -h + 4 + bob, 2, h - 4, '#3a4a80');

  // бита
  if (opts.bat) px(ctx, 5, -h + 5 + bob, 6, 2, '#7a5a30');
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, w / 2, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawCourier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  step: number,
  att: 'idle' | 'attack' | 'swing',
  flicker: boolean,
): void {
  if (flicker && Math.floor(step * 8) % 2 === 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  body(ctx, 12, 22, C.courierBody, '#0e1526', { hood: C.courierHood, face: C.courierFace, box: true, step, bob: 0 });
  if (att === 'attack') px(ctx, 4, -14, 6, 2, '#c8a06a');
  if (att === 'swing') px(ctx, 2, -16, 9, 3, C.box);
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
): void {
  if (knockedDown) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    px(ctx, -6, -4, 12, 4, type === 'PPS' ? C.pps : C.gopnik);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const bob = hitstun ? 0 : 0;
  if (type === 'PPS') {
    body(ctx, 12, 22, C.pps, '#1a2340', { helmet: true, shield: true, step, bob });
  } else if (type === 'DRUNK') {
    const wob = Math.sin(step * 1.7) * 1.2;
    ctx.translate(wob, 0);
    body(ctx, 12, 22, C.drunk, '#241a2a', { step, bob });
    px(ctx, 4, -16, 3, 4, '#8a7a4a'); // бутылка
  } else if (type === 'PICKPOCKET') {
    body(ctx, 10, 20, C.pickpocket, '#1a2230', { hood: '#16202e', face: '#05070d', step, bob });
  } else if (type === 'COLLECTOR') {
    body(ctx, 12, 22, C.collector, '#241c16', { coat: true, step, bob });
  } else if (type === 'BRIGADIER') {
    body(ctx, 14, 24, C.brigadier, '#2a2010', { bat: true, step, bob });
  } else {
    // GOPNIK
    body(ctx, 12, 22, C.gopnik, '#2a1717', { cap: '#3a2020', face: '#1a0e0e', step, bob });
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
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  const color = type === 'BOSS_BERGMAN' ? C.bossBergman : type === 'BOSS_COLLECTOR' ? C.bossCollector : C.bossDefault;
  const h = 28;
  // корпус крупный
  px(ctx, -6, -h + 4, 13, h - 6, color);
  px(ctx, -5, -h + 0, 11, 6, '#141018');
  // голова
  px(ctx, -4, -h - 4, 8, 6, '#16121c');
  // галстук у Бергмана
  if (type === 'BOSS_BERGMAN') px(ctx, -1, -h + 4, 3, 6, '#c0392b');
  if (telegraph) px(ctx, -7, -h - 8, 15, 2, '#ff4757');
  ctx.restore();
}

/** Слой зданий: позиции/высоты зависят от мирового индекса (не от экрана), скролл плавный. */
function layer(
  ctx: CanvasRenderingContext2D,
  camX: number,
  factor: number,
  spacing: number,
  w: number,
  color: string,
  win: string,
  lit: boolean,
  baseH: number,
  varH: number,
): void {
  const horizon = 108; // линия горизонта: здания стоят на ней, вверх
  const off = camX * factor;
  const first = Math.floor(off / spacing) - 1;
  const count = Math.ceil(320 / spacing) + 2;
  for (let i = first; i < first + count; i++) {
    const x = i * spacing - off;
    const hgt = baseH + ((i * 37 + 11) % varH);
    const top = horizon - hgt;
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), top, w, hgt);
    if (lit) {
      ctx.fillStyle = win;
      for (let wy = top + 5; wy < horizon - 4; wy += 10) {
        for (let wx = 4; wx < w - 6; wx += 12) ctx.fillRect(Math.floor(x) + wx, wy, 4, 5);
      }
    }
  }
}

export function drawBackground(ctx: CanvasRenderingContext2D, camX: number): void {
  // небо
  const sky = ctx.createLinearGradient(0, 0, 0, 108);
  sky.addColorStop(0, C.skyTop);
  sky.addColorStop(1, C.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 320, 108);

  // луна
  ctx.fillStyle = C.moon;
  ctx.beginPath();
  ctx.arc(270, 24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.skyTop;
  ctx.beginPath();
  ctx.arc(274, 22, 9, 0, Math.PI * 2);
  ctx.fill();

  // параллакс: дальний (0.2) и средний (0.55)
  layer(ctx, camX, 0.2, 48, 30, C.farBuilding, C.windowDim, false, 40, 40);
  layer(ctx, camX, 0.55, 72, 46, C.midBuilding, C.windowLit, true, 58, 28);

  // улица — полоса по всей глубине (горизонт 108 → низ экрана)
  const ground = ctx.createLinearGradient(0, 108, 0, 180);
  ground.addColorStop(0, '#2a3348');
  ground.addColorStop(1, '#161b28');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 108, 320, 72);
  ctx.fillStyle = C.snowGround;
  ctx.fillRect(0, 108, 320, 2);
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
