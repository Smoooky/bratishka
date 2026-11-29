/**
 * Спрайтовое ядро персонажей: части тела (голова/торс/руки/ноги) — отдельные
 * примитивы, поза собирается из оффсетов частей. Пиксельная сетка P=1
 * (персонажи вдвое меньше окружения — здания в rect-слое 1×, ~70–114 px).
 * Всё fillRect, детерминировано; tint — hit-flash силуэтом.
 */

const P = 1;

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x) * P, Math.floor(y) * P, Math.ceil(w) * P, Math.ceil(h) * P);
}

/** Палитра персонажа по частям тела. */
export interface RigPalette {
  /** Лицо/кожа. */
  face: string;
  /** Головной убор (капюшон/кепка/шлем); при 'none' — волосы/голова. */
  headwear: string;
  torso: string;
  /** Отделка: пояс/галстук/молния/погоны. */
  trim: string;
  legs: string;
  /** Рукава. */
  arms: string;
  /** Кисти рук. */
  hands: string;
  /** Снаряжение: короб/щит/бита/бутылка. */
  gear: string;
}

export type HeadwearKind = 'hood' | 'cap' | 'helmet' | 'ushanka' | 'bare';
export type GearKind = 'box' | 'shield' | 'bat' | 'bottle' | 'none';

/** Описание персонажа: палитра + типы частей. */
export interface Rig {
  palette: RigPalette;
  headwear: HeadwearKind;
  gear: GearKind;
  /** Доп. ширина торса (тяжёлые), px-сетка. */
  bulk?: number;
  /** Масштаб всей фигуры (боссы ~1.25). */
  scale?: number;
}

export type PoseName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'talk'
  | 'jab'
  | 'straight'
  | 'lowkick'
  | 'swing'
  | 'jump'
  | 'jumpkick'
  | 'hurt'
  | 'dodge'
  | 'dead'
  | 'telegraph'
  | 'attack'
  | 'hitstun'
  | 'knockdown';

/** Оффсеты части тела относительно базовой позиции (px-сетка). */
export interface PartPose {
  dx: number;
  dy: number;
  /** Рука вытянута вперёд на N (горизонтально). */
  ext?: number;
  /** Нога поднята/вытянута вперёд на N. */
  lift?: number;
}

/** Кадр позы: оффсеты всех частей + наклон корпуса + лежачий флаг. */
export interface PoseFrame {
  head: PartPose;
  torso: PartPose;
  armF: PartPose;
  armB: PartPose;
  legF: PartPose;
  legB: PartPose;
  /** Наклон корпуса вперёд (голова/руки смещаются на lean). */
  lean: number;
  /** Лежачая поза (dead/knockdown): рисуется горизонтально. */
  prone: boolean;
}

const Z: PartPose = { dx: 0, dy: 0 };

/** Таблица поз: оффсеты частей. phase — фаза цикла ходьбы 0..1. */
export function poseFrame(pose: PoseName, phase: number): PoseFrame {
  const s = Math.sin(phase * Math.PI * 2); // цикл ходьбы
  switch (pose) {
    case 'idle':
      return { head: { dx: 0, dy: s * 0.2 }, torso: Z, armF: Z, armB: Z, legF: Z, legB: Z, lean: 0, prone: false };
    case 'walk':
      return {
        head: Z,
        torso: { dx: 0, dy: Math.abs(s) * -0.4 },
        armF: { dx: 0, dy: 0, ext: s * 1.2 },
        armB: { dx: 0, dy: 0, ext: -s * 1.2 },
        legF: { dx: 0, dy: 0, lift: Math.max(0, s) * 1.6 },
        legB: { dx: 0, dy: 0, lift: Math.max(0, -s) * 1.6 },
        lean: 0.4,
        prone: false,
      };
    case 'run':
      // бег: те же оффсеты, что у ходьбы, но шире амплитуда и сильнее наклон
      return {
        head: { dx: 0, dy: s * 0.2 },
        torso: { dx: 0, dy: Math.abs(s) * -0.6 },
        armF: { dx: 0, dy: 0, ext: s * 1.8 },
        armB: { dx: 0, dy: 0, ext: -s * 1.8 },
        legF: { dx: 0, dy: 0, lift: Math.max(0, s) * 2.4 },
        legB: { dx: 0, dy: 0, lift: Math.max(0, -s) * 2.4 },
        lean: 0.7,
        prone: false,
      };
    case 'talk':
      // болтает: покачивание + периодический жест рукой
      return {
        head: { dx: 0, dy: s * 0.3 },
        torso: Z,
        armF: { dx: 0, dy: 0, ext: Math.max(0, s) * 2.5 },
        armB: { dx: 0, dy: 0, ext: Math.max(0, -s) * 1.5 },
        legF: Z,
        legB: Z,
        lean: 0,
        prone: false,
      };
    case 'jab':
      return { head: Z, torso: Z, armF: { dx: 1, dy: 0, ext: 5 }, armB: { dx: -1, dy: 0 }, legF: Z, legB: Z, lean: 1, prone: false };
    case 'straight':
      return {
        head: { dx: 1, dy: 0 },
        torso: { dx: 1, dy: 0 },
        armF: { dx: 2, dy: 0, ext: 7 },
        armB: { dx: -1, dy: 0 },
        legF: { dx: 1, dy: 0 },
        legB: { dx: -1, dy: 0 },
        lean: 2,
        prone: false,
      };
    case 'lowkick':
      return { head: Z, torso: { dx: 0, dy: 1 }, armF: { dx: -1, dy: 0 }, armB: { dx: 1, dy: 0 }, legF: { dx: 1, dy: 0, lift: 4 }, legB: Z, lean: -1, prone: false };
    case 'swing':
      return {
        head: { dx: -1, dy: 0 },
        torso: { dx: 0, dy: 0 },
        armF: { dx: 1, dy: -3, ext: 6 },
        armB: { dx: 0, dy: -2, ext: 3 },
        legF: Z,
        legB: { dx: -1, dy: 0 },
        lean: -1,
        prone: false,
      };
    case 'jump':
      return { head: Z, torso: Z, armF: { dx: 0, dy: -1 }, armB: { dx: 0, dy: -1 }, legF: { dx: 0, dy: 0, lift: 2.5 }, legB: { dx: 0, dy: 0, lift: 2 }, lean: 0, prone: false };
    case 'jumpkick':
      return { head: Z, torso: Z, armF: { dx: 0, dy: -1 }, armB: { dx: -1, dy: 0 }, legF: { dx: 1, dy: 0, lift: 5 }, legB: { dx: 0, dy: 0, lift: 2 }, lean: 1, prone: false };
    case 'hurt':
      return { head: { dx: -1, dy: 0 }, torso: { dx: -1, dy: 0 }, armF: { dx: -2, dy: -1, ext: 2 }, armB: { dx: -2, dy: 0 }, legF: { dx: 1, dy: 0 }, legB: Z, lean: -2, prone: false };
    case 'dodge':
      return { head: { dx: 1, dy: 2 }, torso: { dx: 0, dy: 2 }, armF: { dx: 1, dy: 1 }, armB: { dx: 0, dy: 1 }, legF: { dx: 1, dy: 0, lift: 1 }, legB: { dx: -1, dy: 0 }, lean: 3, prone: false };
    case 'telegraph':
      // замах врага: рука/оружие подняты назад-вверх — читается ДО удара
      return { head: Z, torso: { dx: -1, dy: 0 }, armF: { dx: -1, dy: -4, ext: 2 }, armB: { dx: -1, dy: -1 }, legF: Z, legB: { dx: -1, dy: 0 }, lean: -1.5, prone: false };
    case 'attack':
      // активный кадр врага: рука/оружие вперёд
      return { head: { dx: 1, dy: 0 }, torso: { dx: 1, dy: 0 }, armF: { dx: 2, dy: -1, ext: 6 }, armB: { dx: -1, dy: 0 }, legF: { dx: 1, dy: 0 }, legB: { dx: -1, dy: 0 }, lean: 2, prone: false };
    case 'hitstun':
      return { head: { dx: -1, dy: 1 }, torso: { dx: -1, dy: 1 }, armF: { dx: -1, dy: 0 }, armB: { dx: -1, dy: 0 }, legF: Z, legB: Z, lean: -2, prone: false };
    case 'knockdown':
    case 'dead':
      return { head: Z, torso: Z, armF: Z, armB: Z, legF: Z, legB: Z, lean: 0, prone: true };
  }
}

/** Голова + головной убор. Origin — центр головы сверху. */
function drawHead(ctx: CanvasRenderingContext2D, x: number, y: number, rig: Rig, col: (c: string) => string): void {
  const p = rig.palette;
  // лицо
  px(ctx, x - 3, y, 6, 5, col(p.face));
  switch (rig.headwear) {
    case 'hood':
      px(ctx, x - 4, y - 1, 8, 4, col(p.headwear));
      px(ctx, x - 4, y + 2, 2, 3, col(p.headwear));
      px(ctx, x + 1, y + 2, 3, 2, col(p.face)); // лицо из капюшона
      break;
    case 'cap':
      px(ctx, x - 3, y - 1, 7, 2, col(p.headwear));
      px(ctx, x + 2, y + 1, 3, 1, col(p.headwear)); // козырёк
      break;
    case 'helmet':
      px(ctx, x - 4, y - 1, 8, 4, col(p.headwear));
      px(ctx, x - 3, y + 2, 6, 1, col(p.trim)); // забрало-полоса
      break;
    case 'ushanka':
      px(ctx, x - 4, y - 2, 8, 3, col(p.headwear));
      px(ctx, x - 4, y + 1, 2, 3, col(p.headwear)); // ушко
      px(ctx, x + 2, y + 1, 2, 3, col(p.headwear));
      break;
    case 'bare':
      px(ctx, x - 3, y - 1, 6, 2, col(p.headwear)); // волосы
      break;
  }
  // глаз (смотрит по facing — origin уже зеркален)
  px(ctx, x + 1, y + 2, 1, 1, col('#0a0c12'));
}

/** Торс + отделка + снаряжение на спине. */
function drawTorso(ctx: CanvasRenderingContext2D, x: number, y: number, rig: Rig, col: (c: string) => string): void {
  const p = rig.palette;
  const bulk = rig.bulk ?? 0;
  px(ctx, x - 4 - bulk, y, 8 + bulk * 2, 11, col(p.torso));
  px(ctx, x - 4 - bulk, y + 8, 8 + bulk * 2, 1, col(p.trim)); // пояс
  if (rig.gear === 'box') {
    px(ctx, x - 8 - bulk, y + 1, 4, 7, col(p.gear)); // короб на спине
    px(ctx, x - 8 - bulk, y + 2, 4, 1, col(p.trim));
  }
}

/** Рука: висящая или вытянутая вперёд (ext), + предмет в руке. */
function drawArm(ctx: CanvasRenderingContext2D, x: number, y: number, pose: PartPose, rig: Rig, front: boolean, col: (c: string) => string): void {
  const p = rig.palette;
  const ext = pose.ext ?? 0;
  if (ext > 0.5) {
    // горизонтальный удар/выпад
    px(ctx, x, y + pose.dy, 3 + ext, 2, col(p.arms));
    px(ctx, x + 3 + ext, y + pose.dy, 2, 2, col(p.hands)); // кулак
    if (front && rig.gear === 'bat') px(ctx, x + 4 + ext, y + pose.dy - 1, 5, 2, col(p.gear));
    if (front && rig.gear === 'bottle') px(ctx, x + 4 + ext, y + pose.dy - 2, 2, 4, col(p.gear));
  } else {
    // висящая
    px(ctx, x + pose.dx, y + pose.dy, 2, 6, col(p.arms));
    px(ctx, x + pose.dx, y + pose.dy + 6, 2, 2, col(p.hands));
    if (front && rig.gear === 'bat') px(ctx, x + pose.dx + 1, y + pose.dy + 2, 5, 2, col(p.gear));
    if (front && rig.gear === 'bottle') px(ctx, x + pose.dx + 1, y + pose.dy + 4, 2, 4, col(p.gear));
  }
  if (front && rig.gear === 'shield') {
    px(ctx, x + 3, y + 1 + pose.dy, 2, 9, col(p.gear)); // щит спереди
    px(ctx, x + 3, y + 4 + pose.dy, 2, 2, col(p.trim));
  }
}

/** Нога: стоящая или поднятая/вытянутая (lift). */
function drawLeg(ctx: CanvasRenderingContext2D, x: number, y: number, pose: PartPose, rig: Rig, col: (c: string) => string): void {
  const p = rig.palette;
  const lift = pose.lift ?? 0;
  if (lift > 0.5) {
    // вытянута вперёд (лоу-кик/прыжок)
    px(ctx, x, y + 6 - lift, 3 + lift, 2, col(p.legs));
    px(ctx, x + 3 + lift, y + 6 - lift, 2, 2, col('#0e1220')); // ботинок
  } else {
    px(ctx, x + pose.dx, y, 3, 7, col(p.legs));
    px(ctx, x + pose.dx + (pose.dy > 0 ? 1 : 0), y + 7, 3, 1, col('#0e1220')); // ступня
  }
}

/**
 * Собрать персонажа из частей. origin = ступни по центру, facing зеркалит.
 * Порядок: дальняя нога → дальняя рука → торс → голова → ближняя нога → ближняя рука.
 */
export function drawRig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: number,
  rig: Rig,
  pose: PoseName,
  phase = 0,
  tint?: string,
): void {
  const f = poseFrame(pose, phase);
  const col = (c: string): string => tint ?? c;
  const sc = rig.scale ?? 1;

  ctx.save();
  ctx.translate(Math.floor(x), Math.floor(y));
  ctx.scale(facing * sc, sc);

  if (f.prone) {
    // лежачий силуэт: торс горизонтально, голова сбоку
    const p = rig.palette;
    px(ctx, -7, -3, 11, 3, col(p.torso));
    px(ctx, 4, -4, 5, 4, col(p.face));
    px(ctx, -9, -3, 3, 2, col(p.legs));
    if (rig.gear === 'box') px(ctx, -4, -5, 4, 2, col(p.gear));
    ctx.restore();
    return;
  }

  const lean = f.lean;
  // базовые точки (px-сетка, ступни y=0)
  const hipY = -8;
  const torsoY = -19;
  const headY = -25;

  // дальняя нога (сзади, слева) / дальняя рука
  drawLeg(ctx, -3 + f.legB.dx, hipY + f.legB.dy, f.legB, rig, col);
  drawArm(ctx, -3 + f.armB.dx + lean * 0.5, torsoY + 2 + f.armB.dy, f.armB, { ...rig, gear: 'none' }, false, col);
  // торс + голова
  drawTorso(ctx, f.torso.dx + lean * 0.5, torsoY + f.torso.dy, rig, col);
  drawHead(ctx, f.head.dx + lean, headY + f.head.dy, rig, col);
  // ближняя нога (спереди, справа) / ближняя рука
  drawLeg(ctx, 1 + f.legF.dx, hipY + f.legF.dy, f.legF, rig, col);
  drawArm(ctx, 3 + f.armF.dx + lean, torsoY + 2 + f.armF.dy, f.armF, rig, true, col);

  ctx.restore();
}
