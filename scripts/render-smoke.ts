/* Headless-прогон графики: мок ctx, все акты, проверка конечности координат. */
import { drawActBackground, drawProps, drawInteractable, drawBreakable, drawMandarin, drawCourier, drawEnemy, drawBoss } from '../src/gfx/render';

let calls = 0;
const bad: string[] = [];

function chk(name: string, vals: number[]): void {
  calls++;
  for (const v of vals) {
    if (!Number.isFinite(v)) {
      bad.push(`${name}: нефинитная координата [${vals.join(',')}]`);
      return;
    }
  }
}

const gradient = { addColorStop: (): void => undefined };

const ctx = {
  fillStyle: '' as unknown,
  font: '',
  textAlign: 'left',
  textBaseline: 'top',
  globalAlpha: 1,
  imageSmoothingEnabled: false,
  fillRect: (x: number, y: number, w: number, h: number) => chk('fillRect', [x, y, w, h]),
  fillText: (_t: string, x: number, y: number) => chk('fillText', [x, y]),
  beginPath: () => undefined,
  arc: (x: number, y: number, r: number) => chk('arc', [x, y, r]),
  ellipse: (x: number, y: number, rx: number, ry: number) => chk('ellipse', [x, y, rx, ry]),
  fill: () => undefined,
  save: () => undefined,
  restore: () => undefined,
  translate: (x: number, y: number) => chk('translate', [x, y]),
  scale: (x: number, y: number) => chk('scale', [x, y]),
  rotate: (a: number) => chk('rotate', [a]),
  createLinearGradient: () => gradient,
} as unknown as CanvasRenderingContext2D;

const buildings = [
  { x: 300, sprite: 'panel_house', hasChristmasTree: true },
  { x: 1500, sprite: 'shop_pawnshop' },
  { x: 2600, sprite: 'shop_chaikhana', hasChristmasTree: true },
  { x: 3800, sprite: 'metro_entrance' },
];

for (let act = 0; act <= 6; act++) {
  for (const camX of [0, 137, 800.5, 2500, 4700]) {
    drawActBackground(ctx, camX, act, act === 2 || act === 5 || act === 6 ? undefined : buildings);
    drawProps(ctx, camX, act, 5000);
  }
  for (const id of ['ORDER1_DOOR', 'SCOOTER', 'TAXI', 'METRO_ENTRANCE', 'CHAIKHANA']) {
    drawInteractable(ctx, 100, 132, id, 1.5, true);
    drawInteractable(ctx, 100, 132, id, 1.5, false);
  }
  drawBreakable(ctx, 50, 140, 'crate');
  drawBreakable(ctx, 50, 140, 'bin');
  drawMandarin(ctx, 60, 130, 2.2);
}
for (const pose of ['idle', 'walk', 'jab', 'straight', 'lowkick', 'swing', 'jump', 'jumpkick', 'hurt', 'dodge', 'dead'] as const) {
  drawCourier(ctx, 100, 140, 1, 3.3, pose, false, undefined);
  drawCourier(ctx, 100, 140, -1, 3.3, pose, true, '#ff4757');
}
for (const t of ['GOPNIK', 'DRUNK', 'PICKPOCKET', 'COLLECTOR', 'PPS', 'CLUB_GUARD', 'BRIGADIER']) {
  drawEnemy(ctx, t, 100, 140, 1, 3.3, false, false, true, undefined);
  drawEnemy(ctx, t, 100, 140, -1, 3.3, true, true, false, '#ffffff');
}
for (const b of ['BOSS_COLLECTOR', 'BOSS_TORPEDA', 'BOSS_BODYGUARD', 'BOSS_COMMANDER', 'BOSS_BRIDGE', 'BOSS_BERGMAN']) {
  drawBoss(ctx, b, 100, 140, 1, true, undefined, 1);
  drawBoss(ctx, b, 100, 140, -1, false, '#ff4757', 2);
}

console.log(`вызовов рисования: ${calls}`);
if (bad.length > 0) {
  console.error(`ПРОБЛЕМЫ (${bad.length}):`);
  for (const b of bad.slice(0, 20)) console.error('  ' + b);
  process.exit(1);
}
console.log('OK: все координаты конечны, ошибок нет');
