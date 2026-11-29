/**
 * Placeholder renderer for an act: procedural parallax city, buildings from
 * ActConfig, actors as simple pixel silhouettes, snow, HUD. Real sprite atlases
 * (03-art-and-audio §3) replace the draw* helpers later without touching logic.
 */

import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import type { InputDevice } from '../core/InputManager';
import type { Building } from '../data/schema/ActConfig';
import type { Actor } from '../entities/Actor';
import type { Courier } from '../entities/Courier';
import type { Enemy } from '../entities/EnemyAI';
import { DEBT_TOTAL, formatClock, formatMoney, timerRunning } from '../state/SaveState';
import { mulberry32 } from '../systems/WeatherSystem';
import type { World } from '../world/World';
import { PAL } from './palette';
import { drawText, setFont } from './text';

interface FarBlock {
  x: number;
  w: number;
  h: number;
  windows: number[];
}

const FAR_PARALLAX = 0.25;

export class WorldRenderer {
  private readonly farBlocks: FarBlock[] = [];
  private readonly farSpan: number;

  constructor(levelLength: number) {
    const rand = mulberry32(1345);
    let x = -20;
    this.farSpan = levelLength * FAR_PARALLAX + BASE_WIDTH + 40;
    while (x < this.farSpan) {
      const w = 36 + Math.floor(rand() * 34);
      const h = 50 + Math.floor(rand() * 50);
      const cols = Math.floor((w - 6) / 5);
      const rows = Math.floor((h - 6) / 6);
      const windows: number[] = [];
      for (let i = 0; i < cols * rows; i++) {
        const r = rand();
        windows.push(r < 0.35 ? 1 : r < 0.42 ? 2 : r < 0.45 ? 3 : 0);
      }
      this.farBlocks.push({ x, w, h, windows });
      x += w + 4 + Math.floor(rand() * 10);
    }
  }

  render(ctx: CanvasRenderingContext2D, world: World, alpha: number, device: InputDevice): void {
    const camRaw = world.prevCameraX + (world.cameraX - world.prevCameraX) * alpha;
    let shakeX = 0;
    let shakeY = 0;
    if (world.shake > 0) {
      shakeX = ((world.ticks * 7) % 3) - 1;
      shakeY = ((world.ticks * 5) % 3) - 1;
    }
    const cam = Math.floor(camRaw) - shakeX;

    this.drawSky(ctx);
    this.drawFar(ctx, cam);
    ctx.save();
    ctx.translate(0, shakeY);
    this.drawStreet(ctx, world, cam);
    for (const b of world.config.buildings) this.drawBuilding(ctx, b, cam);
    this.drawInteractables(ctx, world, cam);
    this.drawActors(ctx, world, cam, alpha);
    ctx.restore();
    this.drawSnow(ctx, world);
    this.drawObjectiveArrow(ctx, world, cam);
    this.drawPrompt(ctx, world, cam, device);
    drawHud(ctx, world, device);
  }

  // --- background ----------------------------------------------------------

  private drawSky(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = PAL.night0;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    ctx.fillStyle = PAL.night1;
    ctx.fillRect(0, 40, BASE_WIDTH, 80);
  }

  private drawFar(ctx: CanvasRenderingContext2D, cam: number): void {
    const off = Math.floor(cam * FAR_PARALLAX);
    const base = 100;
    for (const b of this.farBlocks) {
      const sx = b.x - off;
      if (sx + b.w < 0 || sx > BASE_WIDTH) continue;
      ctx.fillStyle = PAL.night2;
      ctx.fillRect(sx, base - b.h, b.w, b.h);
      const cols = Math.floor((b.w - 6) / 5);
      for (let i = 0; i < b.windows.length; i++) {
        const v = b.windows[i];
        if (!v) continue;
        ctx.fillStyle = v === 1 ? PAL.warm2 : v === 2 ? PAL.ice : PAL.garland;
        const cx = sx + 3 + (i % cols) * 5;
        const cy = base - b.h + 4 + Math.floor(i / cols) * 6;
        ctx.fillRect(cx, cy, 2, 3);
      }
    }
  }

  private drawStreet(ctx: CanvasRenderingContext2D, world: World, cam: number): void {
    const [top] = world.config.walkBoundsY;
    // Sidewalk
    ctx.fillStyle = PAL.snow1;
    ctx.fillRect(0, top - 6, BASE_WIDTH, BASE_HEIGHT - top + 6);
    ctx.fillStyle = PAL.snow0;
    ctx.fillRect(0, top - 6, BASE_WIDTH, 3);
    // Road edge
    ctx.fillStyle = PAL.night2;
    ctx.fillRect(0, 172, BASE_WIDTH, 8);
    ctx.fillStyle = PAL.grey;
    ctx.fillRect(0, 171, BASE_WIDTH, 1);
    // Lamp posts every 160 px with a warm pool of light
    for (let x = Math.floor(cam / 160) * 160; x < cam + BASE_WIDTH + 160; x += 160) {
      const sx = x - cam + 70;
      ctx.fillStyle = 'rgba(255, 165, 2, 0.18)';
      ctx.beginPath();
      ctx.ellipse(sx, top + 26, 30, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAL.night2;
      ctx.fillRect(sx, top - 50, 2, 56);
      ctx.fillStyle = PAL.warm1;
      ctx.fillRect(sx - 2, top - 52, 6, 3);
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: Building, cam: number): void {
    const w = b.width ?? 140;
    const sx = Math.floor(b.x - cam);
    if (sx + w < -20 || sx > BASE_WIDTH + 20) return;
    const top = 30;
    const bottom = 108;
    const shop = b.sprite.startsWith('shop_');
    ctx.fillStyle = shop ? PAL.panelDark : PAL.panel;
    ctx.fillRect(sx, top, w, bottom - top);
    // Snow on the roof edge
    ctx.fillStyle = PAL.snow0;
    ctx.fillRect(sx - 1, top - 2, w + 2, 3);
    // Windows
    for (let wy = top + 6; wy < bottom - 26; wy += 12) {
      for (let wx = sx + 6; wx < sx + w - 8; wx += 14) {
        const lit = (Math.floor(wx + cam) * 7 + wy * 3) % 5 !== 0;
        ctx.fillStyle = lit ? PAL.warm2 : PAL.night1;
        ctx.fillRect(wx, wy, 7, 6);
      }
    }
    // Door
    const doorX = sx + Math.floor(w / 2) - 8;
    ctx.fillStyle = PAL.night1;
    ctx.fillRect(doorX, bottom - 22, 16, 22);
    ctx.fillStyle = PAL.warm1;
    ctx.fillRect(doorX + 6, bottom - 27, 4, 2);
    // Sign
    if (b.label) {
      setFont(ctx, 8);
      const tw = Math.ceil(ctx.measureText(b.label).width) + 6;
      const signX = sx + Math.floor((w - tw) / 2);
      ctx.fillStyle = shop ? PAL.warm0 : PAL.night0;
      ctx.fillRect(signX, bottom - 40, tw, 11);
      drawText(ctx, b.label, signX + 3, bottom - 38, shop ? PAL.night0 : PAL.snow0, 'left', false);
    }
    if (b.hasChristmasTree) this.drawTree(ctx, sx + w - 18, bottom);
  }

  private drawTree(ctx: CanvasRenderingContext2D, x: number, groundY: number): void {
    ctx.fillStyle = '#1f6b3a';
    for (let i = 0; i < 4; i++) {
      const half = 3 + i * 3;
      ctx.fillRect(x - half, groundY - 34 + i * 7, half * 2, 7);
    }
    ctx.fillStyle = PAL.coat;
    ctx.fillRect(x - 1, groundY - 6, 3, 6);
    const colors = [PAL.alarm, PAL.warm1, PAL.ice, PAL.garland];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = colors[i % colors.length]!;
      ctx.fillRect(x - 8 + ((i * 5) % 16), groundY - 30 + Math.floor(i * 3.2), 1, 1);
    }
    ctx.fillStyle = PAL.warm1;
    ctx.fillRect(x - 1, groundY - 37, 2, 2);
  }

  private drawInteractables(ctx: CanvasRenderingContext2D, world: World, cam: number): void {
    for (const it of world.availableInteractables()) {
      const sx = Math.floor(it.x - cam);
      if (sx < -20 || sx > BASE_WIDTH + 20) continue;
      if (it.id === 'SCOOTER') {
        drawScooter(ctx, sx - 8, (it.y ?? 150) - 2, 1);
        continue;
      }
      // Glow under the door that waits for the courier.
      const pulse = 0.25 + 0.15 * Math.sin(world.ticks / 12);
      ctx.fillStyle = `rgba(255, 165, 2, ${pulse.toFixed(2)})`;
      ctx.fillRect(sx - 10, (it.y ?? 118) - 4, 20, 3);
    }
  }

  // --- actors --------------------------------------------------------------

  private drawActors(ctx: CanvasRenderingContext2D, world: World, cam: number, alpha: number): void {
    const actors: Actor[] = [...world.enemies, world.courier];
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      const p = a.lerp(alpha);
      const sx = Math.floor(p.x - cam);
      const sy = Math.floor(p.y);
      if (sx < -32 || sx > BASE_WIDTH + 32) continue;
      // Shadow
      ctx.fillStyle = 'rgba(6, 8, 15, 0.35)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 8, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (a.invuln > 0 && Math.floor(a.invuln / 3) % 2 === 0 && a.phase !== 'down') continue;
      if (a === world.courier) drawCourier(ctx, world.courier, sx, sy - Math.floor(p.z), world.state.vehicle);
      else drawEnemy(ctx, a as Enemy, sx, sy - Math.floor(p.z));
    }
  }

  private drawSnow(ctx: CanvasRenderingContext2D, world: World): void {
    for (const f of world.weather.flakes) {
      ctx.fillStyle = f.depth > 0.5 ? PAL.snow0 : PAL.snow1;
      ctx.fillRect(Math.floor(f.x), Math.floor(f.y), f.size, f.size);
    }
  }

  // --- guidance ------------------------------------------------------------

  private drawObjectiveArrow(ctx: CanvasRenderingContext2D, world: World, cam: number): void {
    const obj = world.currentObjective();
    if (!obj || world.pendingDialog || world.cameraLocked) return;
    const sx = obj.targetX - cam;
    const bob = Math.floor(Math.sin(world.ticks / 10) * 2);
    ctx.fillStyle = PAL.warm1;
    if (sx > BASE_WIDTH - 6) triangle(ctx, BASE_WIDTH - 10, 90, 1);
    else if (sx < 6) triangle(ctx, 10, 90, -1);
    else {
      // Down-pointing arrow over the target.
      const y = 80 + bob;
      ctx.fillRect(Math.floor(sx) - 1, y - 6, 3, 5);
      ctx.beginPath();
      ctx.moveTo(sx - 4, y - 1);
      ctx.lineTo(sx + 4, y - 1);
      ctx.lineTo(sx, y + 4);
      ctx.fill();
    }
  }

  private drawPrompt(ctx: CanvasRenderingContext2D, world: World, cam: number, device: InputDevice): void {
    const it = world.nearbyInteractable();
    if (!it || world.pendingDialog) return;
    const key = device === 'gamepad' ? 'B' : 'E';
    const text = `[${key}] ${it.label ?? ''}`.trim();
    setFont(ctx, 8);
    const sx = Math.floor(world.courier.x - cam);
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = PAL.uiBg;
    ctx.fillRect(Math.floor(sx - tw / 2) - 3, Math.floor(world.courier.y) - 46, Math.ceil(tw) + 6, 11);
    drawText(ctx, text, sx, Math.floor(world.courier.y) - 44, PAL.white, 'center', false);
  }
}

function triangle(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1): void {
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x, y + 5);
  ctx.lineTo(x + dir * 6, y);
  ctx.closePath();
  ctx.fill();
}

function drawScooter(ctx: CanvasRenderingContext2D, x: number, y: number, facing: 1 | -1): void {
  ctx.fillStyle = PAL.night0;
  ctx.fillRect(x + 2, y - 2, 3, 3);
  ctx.fillRect(x + 13, y - 2, 3, 3);
  ctx.fillStyle = PAL.garland;
  ctx.fillRect(x + 3, y - 4, 13, 2);
  const stemX = facing === 1 ? x + 14 : x + 3;
  ctx.fillRect(stemX, y - 16, 2, 12);
  ctx.fillRect(stemX - 2, y - 17, 6, 2);
}

function drawCourier(ctx: CanvasRenderingContext2D, c: Courier, x: number, y: number, vehicle: string | null): void {
  const f = c.facing;
  if (c.phase === 'down') {
    ctx.fillStyle = PAL.hoodie;
    ctx.fillRect(x - 12, y - 6, 24, 6);
    ctx.fillStyle = PAL.warm0;
    ctx.fillRect(x - f * 12 - 4, y - 9, 8, 7);
    return;
  }
  const riding = c.riding && vehicle;
  if (riding) drawScooter(ctx, x - 9, y, f);
  const lift = riding ? 4 : 0;
  const walkPhase = c.phase === 'walk' ? Math.floor(c.phaseTicks / 6) % 2 : 0;
  // Legs
  ctx.fillStyle = PAL.night0;
  if (!riding) {
    ctx.fillRect(x - 4, y - 10, 3, 10 - walkPhase);
    ctx.fillRect(x + 1, y - 10, 3, 10 - (1 - walkPhase));
  }
  // Body (hoodie)
  ctx.fillStyle = PAL.hoodie;
  ctx.fillRect(x - 5, y - 22 - lift, 10, 13);
  // Hood + shadowed face
  ctx.fillRect(x - 4, y - 28 - lift, 8, 7);
  ctx.fillStyle = PAL.skinShadow;
  ctx.fillRect(x + (f === 1 ? 1 : -4), y - 26 - lift, 3, 3);
  // Thermal box on the back (or swung in front)
  const move = c.currentMove;
  const swinging = move?.name === 'box';
  ctx.fillStyle = PAL.warm0;
  if (swinging) ctx.fillRect(x + f * 7 - (f === 1 ? 0 : 10), y - 24 - lift, 10, 10);
  else ctx.fillRect(x - f * 5 - (f === 1 ? 6 : 0), y - 24 - lift, 6, 10);
  ctx.fillStyle = PAL.snow0;
  if (!swinging) ctx.fillRect(x - f * 5 - (f === 1 ? 6 : 0), y - 20 - lift, 6, 1);
  // Strike
  if (move && move.name !== 'box') {
    ctx.fillStyle = PAL.hoodie;
    const kick = move.name === 'kick' || move.name === 'jumpKick';
    const reach = Math.min(move.range - 6, 14);
    if (kick) ctx.fillRect(x + (f === 1 ? 2 : -2 - reach), y - 10, reach, 3);
    else ctx.fillRect(x + (f === 1 ? 4 : -4 - reach), y - 19 - lift, reach, 3);
  }
  // Breath on the frost every 2 s
  if (c.phase === 'idle' && c.phaseTicks % 120 < 20) {
    ctx.fillStyle = 'rgba(223, 230, 233, 0.6)';
    ctx.fillRect(x + f * 6, y - 26 - lift - Math.floor((c.phaseTicks % 120) / 6), 2, 2);
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, x: number, y: number): void {
  const f = e.facing;
  if (e.phase === 'down' || e.phase === 'dead') {
    ctx.fillStyle = PAL.coat;
    ctx.fillRect(x - 12, y - 6, 24, 6);
    ctx.fillStyle = PAL.alarm;
    ctx.fillRect(x - f * 12 - 3, y - 8, 6, 4);
    return;
  }
  const sway = e.type === 'DRUNK' ? Math.round(Math.sin(e.phaseTicks / 9) * 1.5) : 0;
  ctx.fillStyle = PAL.night0;
  ctx.fillRect(x - 4, y - 10, 3, 10);
  ctx.fillRect(x + 1, y - 10, 3, 10);
  ctx.fillStyle = e.type === 'POLICE' ? PAL.police : PAL.coat;
  ctx.fillRect(x - 6 + sway, y - 23, 12, 14);
  ctx.fillStyle = '#c99a7b';
  ctx.fillRect(x - 3 + sway, y - 29, 7, 6);
  // Ushanka
  ctx.fillStyle = PAL.alarm;
  ctx.fillRect(x - 4 + sway, y - 31, 9, 3);
  if (e.phase === 'windup') {
    // Telegraph: raised fist flashing.
    ctx.fillStyle = Math.floor(e.phaseTicks / 3) % 2 === 0 ? PAL.warm1 : PAL.white;
    ctx.fillRect(x - f * 4 + sway, y - 34, 4, 4);
  } else if (e.phase === 'recover' && e.phaseTicks < 8) {
    ctx.fillStyle = PAL.coat;
    ctx.fillRect(x + (f === 1 ? 5 : -17), y - 20, 12, 3);
  }
}

/** HUD layout per 04-tech-spec §6.10 U-01. */
export function drawHud(ctx: CanvasRenderingContext2D, world: World, device: InputDevice): void {
  const s = world.state;
  // HP and stamina, top left
  ctx.fillStyle = PAL.uiBg;
  ctx.fillRect(3, 3, 66, 13);
  ctx.fillStyle = PAL.night2;
  ctx.fillRect(5, 5, 62, 5);
  ctx.fillStyle = PAL.alarm;
  ctx.fillRect(5, 5, Math.round((62 * s.hp) / 100), 5);
  ctx.fillStyle = PAL.night2;
  ctx.fillRect(5, 11, 62, 3);
  ctx.fillStyle = PAL.garland;
  ctx.fillRect(5, 11, Math.round((62 * s.stamina) / 100), 3);

  setFont(ctx, 8);
  // Money, top right (debt only once Act I starts)
  drawText(ctx, formatMoney(s.money), BASE_WIDTH - 4, 4, PAL.warm1, 'right');
  if (timerRunning(s) && !s.moneyCounterBroken) {
    drawText(ctx, `Долг ${formatMoney(DEBT_TOTAL)}`, BASE_WIDTH - 4, 14, PAL.alarm, 'right');
  }

  // Timer and wanted stars, top centre (no timer in Act 0)
  if (timerRunning(s)) drawText(ctx, formatClock(s.timeMinutes), BASE_WIDTH / 2, 4, PAL.white, 'center');
  if (s.policeHeat > 0) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < s.policeHeat ? (world.ticks % 30 < 15 ? PAL.alarm : PAL.police) : PAL.night2;
      ctx.fillRect(BASE_WIDTH / 2 - 13 + i * 10, 15, 6, 6);
    }
  }

  // Courier app objective (Act 0 puts it where the timer will be)
  const obj = world.currentObjective();
  if (obj) {
    drawText(ctx, obj.text, 4, 20, PAL.snow0, 'left');
  }

  // Tutorial hint, bottom centre
  const hint = world.tutorial.active(device);
  if (hint && !world.pendingDialog) {
    const tw = ctx.measureText(hint.text).width;
    ctx.fillStyle = PAL.uiBg;
    ctx.fillRect(Math.floor(BASE_WIDTH / 2 - tw / 2) - 4, 160, Math.ceil(tw) + 8, 13);
    drawText(ctx, hint.text, BASE_WIDTH / 2, 163, PAL.warm1, 'center', false);
  }
}
