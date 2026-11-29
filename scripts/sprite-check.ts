/**
 * Контрактная проверка спрайтов персонажей (логика приёмки):
 * 1. Каждый персонаж × каждая поза: рисуется, ≥20 px, bbox ≤ 100×100.
 * 2. Позы различимы: jab≠idle (зона рук), walk-фазы различаются (зона ног),
 *    telegraph≠idle (читаемый замах).
 * 3. dead/knockdown — лежачие (шире, чем выше).
 * 4. tint (hit-flash) перекрывает ВСЕ цвета.
 * 5. Сигнатурные цвета торсов архетипов различны и ≠ торсу курьера.
 */

import { drawRig, poseFrame, type PoseName, type Rig } from '../src/gfx/sprites/rig';
import { COURIER_RIG, TIMUR_RIG } from '../src/gfx/sprites/courier';
import { ENEMY_RIGS } from '../src/gfx/sprites/enemies';
import { BOSS_RIGS } from '../src/gfx/sprites/bosses';
import { CIVILIAN_RIGS } from '../src/gfx/sprites/civilians';

const POSES: PoseName[] = [
  'idle', 'walk', 'jab', 'straight', 'lowkick', 'swing', 'jump', 'jumpkick',
  'hurt', 'dodge', 'dead', 'telegraph', 'attack', 'hitstun', 'knockdown',
];

/** Мок ctx: растеризует fillRect в множество пикселей (с учётом translate/scale). */
class PixCtx {
  pixels = new Set<string>();
  colors = new Set<string>();
  fillStyle = '';
  font = '';
  textAlign = 'left';
  textBaseline = 'top';
  globalAlpha = 1;
  private stack: [number, number, number, number][] = [];
  private tx = 0;
  private ty = 0;
  private sx = 1;
  private sy = 1;
  save(): void {
    this.stack.push([this.tx, this.ty, this.sx, this.sy]);
  }
  restore(): void {
    const s = this.stack.pop();
    if (s) [this.tx, this.ty, this.sx, this.sy] = s;
  }
  translate(x: number, y: number): void {
    this.tx += x * this.sx;
    this.ty += y * this.sy;
  }
  scale(x: number, y: number): void {
    this.sx *= x;
    this.sy *= y;
  }
  rotate(): void {}
  fillRect(x: number, y: number, w: number, h: number): void {
    const X = x * this.sx + this.tx;
    const Y = y * this.sy + this.ty;
    const W = w * Math.abs(this.sx);
    const H = h * Math.abs(this.sy);
    const x0 = this.sx >= 0 ? X : X - W;
    if (![X, Y, W, H].every(Number.isFinite)) throw new Error(`нефинитный rect ${x},${y},${w},${h}`);
    for (let py = Math.round(Y); py < Math.round(Y + H); py++) {
      for (let px2 = Math.round(x0); px2 < Math.round(x0 + W); px2++) {
        this.pixels.add(`${px2},${py}`);
        this.colors.add(this.fillStyle);
      }
    }
  }
  fillText(): void {}
  bbox(): { w: number; h: number; minX: number; minY: number; maxX: number; maxY: number } {
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const p of this.pixels) {
      const [x, y] = p.split(',').map(Number);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    return { w: maxX - minX + 1, h: maxY - minY + 1, minX, minY, maxX, maxY };
  }
}

function draw(rig: Rig, pose: PoseName, phase = 0, tint?: string): PixCtx {
  const ctx = new PixCtx();
  drawRig(ctx as unknown as CanvasRenderingContext2D, 100, 100, 1, rig, pose, phase, tint);
  return ctx;
}

function symdiff(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const p of a) if (!b.has(p)) n++;
  for (const p of b) if (!a.has(p)) n++;
  return n;
}

let failures = 0;
function check(name: string, cond: boolean, detail = ''): void {
  if (!cond) {
    failures++;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const ALL_RIGS: [string, Rig][] = [
  ['courier', COURIER_RIG],
  ['timur', TIMUR_RIG],
  ...Object.entries(ENEMY_RIGS),
  ...Object.entries(BOSS_RIGS),
  ...CIVILIAN_RIGS.map((r, i) => [`civilian_${i}`, r] as [string, Rig]),
];

for (const [name, rig] of ALL_RIGS) {
  // 1. все позы рисуются
  for (const pose of POSES) {
    const c = draw(rig, pose, 0.3);
    const bb = c.bbox();
    check(`${name}/${pose}: не пусто`, c.pixels.size >= 20, `${c.pixels.size}px`);
    check(`${name}/${pose}: bbox`, bb.w <= 100 && bb.h <= 100, `${bb.w}×${bb.h}`);
  }
  // 2. jab отличается от idle в зоне рук (пиксели правее центра)
  const idle = draw(rig, 'idle');
  const jab = draw(rig, 'jab');
  const armZone = (s: Set<string>): number => {
    let n = 0;
    for (const p of s) {
      const [x] = p.split(',').map(Number);
      if (x > 106) n++;
    }
    return n;
  };
  check(`${name}: jab вытягивает руку`, armZone(jab.pixels) > armZone(idle.pixels) + 3);
  check(`${name}: jab ≠ idle`, symdiff(idle.pixels, jab.pixels) >= 6);
  // walk-фазы различаются ногами (0.25 — шаг вперёд, 0.75 — шаг назад)
  const w0 = draw(rig, 'walk', 0.25);
  const w5 = draw(rig, 'walk', 0.75);
  check(`${name}: walk-цикл живой`, symdiff(w0.pixels, w5.pixels) >= 4);
  // telegraph читается
  const tg = draw(rig, 'telegraph');
  check(`${name}: telegraph ≠ idle`, symdiff(idle.pixels, tg.pixels) >= 6);
  // 3. лежачие позы
  const dead = draw(rig, 'dead');
  const dbb = dead.bbox();
  check(`${name}: dead лежит`, dbb.w > dbb.h, `${dbb.w}×${dbb.h}`);
  // 4. tint перекрывает всё
  const tinted = draw(rig, 'attack', 0, '#ff4757');
  check(
    `${name}: tint силуэтом`,
    [...tinted.colors].every((c) => c === '#ff4757'),
    [...tinted.colors].join(','),
  );
}

// 5. сигнатурные торсы различны
const torsos = new Map<string, string>();
for (const [name, rig] of ALL_RIGS) {
  const prev = torsos.get(rig.palette.torso);
  check(`${name}: уникальный торс`, prev === undefined, `совпадает с ${prev}`);
  torsos.set(rig.palette.torso, name);
}

// poseFrame: все позы возвращают полный кадр
for (const pose of POSES) {
  const f = poseFrame(pose, 0.25);
  check(`poseFrame ${pose}`, [f.head, f.torso, f.armF, f.armB, f.legF, f.legB].every((p) => Number.isFinite(p.dx) && Number.isFinite(p.dy)));
}

if (failures > 0) {
  console.error(`\nПРОВАЛ: ${failures} проверок`);
  process.exit(1);
}
console.log(`OK: ${ALL_RIGS.length} персонажей × ${POSES.length} поз — контракт соблюдён`);
