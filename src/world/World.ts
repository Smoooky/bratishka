/**
 * One act being played: the courier, enemies, camera, triggers, waves,
 * objectives and tutorial hints, driven by an ActConfig. Pure logic, no
 * canvas, so whole acts can be played headless in tests.
 *
 * The world never opens dialogs itself: it raises `pendingDialog`, and the
 * Play screen runs it (the world is frozen while a dialog is up).
 */

import { TICKS_PER_GAME_MINUTE } from '../core/GameLoop';
import type { CompiledAct, Interactable, Wave } from '../data/schema/ActConfig';
import { Courier } from '../entities/Courier';
import { Enemy, resolveSpawnType } from '../entities/EnemyAI';
import { BASE_WIDTH } from '../config';
import { MIDNIGHT_MINUTES, timerRunning, type SaveState } from '../state/SaveState';
import { pickTargets, type MoveDef } from '../systems/CombatSystem';
import type { CallHook } from '../systems/DialogSystem';
import type { KarmaSystem } from '../systems/KarmaSystem';
import { TutorialSystem } from '../systems/TutorialSystem';
import { WeatherSystem } from '../systems/WeatherSystem';

export interface WorldInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  punch: boolean;
  box: boolean;
  jump: boolean;
  interact: boolean;
}

export const NO_INPUT: WorldInput = { moveX: 0, moveY: 0, sprint: false, punch: false, box: false, jump: false, interact: false };

/** How close (px on X) the courier must be to use an interactable. */
export const INTERACT_RANGE = 18;
/** Courier screen position when the camera follows. */
const CAMERA_LEAD = 120;
/** Max enemies on screen (02 §5.10). */
export const MAX_ENEMIES = 6;

export type WorldEvent =
  | { type: 'actTransition'; act: number }
  | { type: 'death' }
  | { type: 'timeUp' }
  | { type: 'sfx'; name: string };

interface ActiveWave {
  wave: Wave;
  enemies: Enemy[];
  lock: { min: number; max: number } | null;
}

export class World {
  readonly courier: Courier;
  enemies: Enemy[] = [];
  cameraX = 0;
  prevCameraX = 0;
  readonly tutorial: TutorialSystem;
  readonly weather = new WeatherSystem();
  pendingDialog: string | null = null;
  readonly events: WorldEvent[] = [];
  hitstop = 0;
  shake = 0;
  /** Effects toggle (U-04 accessibility): no screen shake. */
  shakeEnabled = true;
  ticks = 0;

  private wave: ActiveWave | null = null;
  private readonly firedTriggers = new Set<string>();
  private readonly startedWaves = new Set<string | number>();
  private moveAnchor: { x: number; y: number } | null = null;

  constructor(
    readonly act: CompiledAct,
    readonly state: SaveState,
    private readonly karma: KarmaSystem,
  ) {
    const cfg = act.config;
    const [minY, maxY] = cfg.walkBoundsY;
    const startX = state.checkpoint.act === cfg.actId && state.checkpoint.x > 0 ? state.checkpoint.x : cfg.startX ?? 40;
    this.courier = new Courier(startX, Math.round((minY + maxY) / 2), state.hp);
    this.tutorial = new TutorialSystem(cfg.hints ?? []);
    this.snapCamera();
  }

  get config() {
    return this.act.config;
  }

  get cameraLocked(): boolean {
    return this.wave?.lock != null;
  }

  // -------------------------------------------------------------------------
  // Tick
  // -------------------------------------------------------------------------

  update(input: WorldInput): void {
    this.ticks++;
    this.prevCameraX = this.cameraX;
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    if (this.shake > 0) this.shake--;

    const c = this.courier;
    const [minY, maxY] = this.config.walkBoundsY;
    const lock = this.wave?.lock;
    const bounds = {
      minX: lock ? lock.min + 8 : 8,
      maxX: lock ? lock.max - 8 : this.config.length - 8,
      minY,
      maxY,
    };

    if (input.interact && c.grounded && c.phase !== 'attack' && c.phase !== 'hurt' && c.phase !== 'down') {
      if (this.tryInteract()) return;
    }

    c.update(input, this.state, bounds, { strike: (move, dmg) => this.resolveCourierStrike(move, dmg) });
    this.trackMoveHint();

    for (const e of this.enemies) {
      e.update(c, { hitTarget: (enemy, move) => this.resolveEnemyStrike(enemy, move) });
      e.y = Math.min(Math.max(e.y, minY), maxY);
      if (lock) e.x = Math.min(Math.max(e.x, lock.min - 30), lock.max + 30);
    }

    this.updateWave();
    this.updateTriggers();
    this.updateCamera();
    this.weather.update(this.cameraX);
    this.tutorial.tick();
    this.karma.tick(this.state);
    this.updateClock();

    if (!c.alive && c.phase === 'down' && c.phaseTicks >= 40) this.events.push({ type: 'death' });
  }

  // -------------------------------------------------------------------------
  // Interaction
  // -------------------------------------------------------------------------

  /** Interactables currently usable (not hidden, requirements met). */
  availableInteractables(): Interactable[] {
    return this.config.interactables.filter((it) => this.isAvailable(it));
  }

  isAvailable(it: Interactable): boolean {
    return !this.act.interactableHide.get(it.id)!(this.state) && this.act.interactableRequires.get(it.id)!(this.state);
  }

  /** The interactable the courier would use now, if any. */
  nearbyInteractable(): Interactable | null {
    if (this.wave) return null;
    let best: Interactable | null = null;
    for (const it of this.availableInteractables()) {
      const d = Math.abs(it.x - this.courier.x);
      if (d <= INTERACT_RANGE && (!best || d < Math.abs(best.x - this.courier.x))) best = it;
    }
    return best;
  }

  private tryInteract(): boolean {
    const it = this.nearbyInteractable();
    if (it) {
      this.courier.dismount();
      this.courier.setPhase('idle');
      this.tutorial.notify('interacted');
      this.pendingDialog = it.dialogId;
      return true;
    }
    if (this.state.vehicle && !this.wave) {
      this.courier.toggleRide(this.state);
      this.tutorial.notify('rideToggled');
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Hooks from dialogs
  // -------------------------------------------------------------------------

  runHook(hook: CallHook): void {
    switch (hook.name) {
      case 'tutorial':
        if (hook.arg) {
          this.tutorial.show(hook.arg);
          if (hook.arg === 'move') this.moveAnchor = { x: this.courier.x, y: this.courier.y };
        }
        break;
      case 'spawn':
        if (hook.arg) this.startWave(hook.arg);
        break;
      case 'act_transition':
        this.events.push({ type: 'actTransition', act: Number(hook.arg) });
        break;
      default:
        // spawn_police_patrol, heat_ping, cutscene: Act I+ features, not in the slice core yet.
        console.info(`[world] hook ${hook.name}(${hook.arg ?? ''}) is not implemented yet`);
    }
  }

  private trackMoveHint(): void {
    if (!this.moveAnchor) return;
    if (Math.hypot(this.courier.x - this.moveAnchor.x, this.courier.y - this.moveAnchor.y) > 40) {
      this.tutorial.notify('moved');
      this.moveAnchor = null;
    }
  }

  // -------------------------------------------------------------------------
  // Waves and combat
  // -------------------------------------------------------------------------

  startWave(id: string): void {
    const wave = this.config.waves.find((w) => w.id === id);
    if (wave) this.beginWave(wave, this.courier.x);
  }

  private beginWave(wave: Wave, originX: number): void {
    const key = wave.id ?? wave.triggerX ?? 0;
    if (this.startedWaves.has(key)) return;
    this.startedWaves.add(key);
    this.courier.dismount();
    let lock: ActiveWave['lock'] = null;
    if (wave.lockCamera) {
      const min = Math.min(Math.max(this.cameraX, 0), Math.max(0, this.config.length - BASE_WIDTH));
      lock = { min, max: min + BASE_WIDTH };
    }
    const enemies: Enemy[] = [];
    for (const s of wave.spawns) {
      if (this.enemies.length + enemies.length >= MAX_ENEMIES) break;
      enemies.push(new Enemy(resolveSpawnType(s.type, this.state.policeHeat), originX + s.offsetX, s.y));
    }
    this.enemies.push(...enemies);
    this.wave = { wave, enemies, lock };
  }

  private updateWave(): void {
    for (const w of this.config.waves) {
      if (w.triggerX !== undefined && this.courier.x >= w.triggerX) this.beginWave(w, w.triggerX);
    }
    if (this.wave && this.wave.enemies.every((e) => e.defeated)) {
      const done = this.wave.wave;
      this.wave = null;
      this.tutorial.notify('waveCleared');
      if (done.onClear) this.pendingDialog = done.onClear;
    }
    // Lying bodies fade out after a while once the fight is over.
    this.enemies = this.enemies.filter((e) => !(e.defeated && e.phaseTicks > 240 && !this.wave?.enemies.includes(e)));
  }

  private resolveCourierStrike(move: MoveDef, damage: number): void {
    const targets = pickTargets(this.courier, move, this.enemies.filter((e) => e.vulnerable));
    let landed = false;
    for (const t of targets) landed = t.takeHit(move, damage, this.courier.x) || landed;
    if (!landed) return;
    this.tutorial.notify('hitLanded');
    this.events.push({ type: 'sfx', name: move.name === 'box' ? 'hit_box' : 'hit_punch' });
    this.hitstop = Math.max(this.hitstop, move.hitstop);
    if (this.shakeEnabled) this.shake = Math.max(this.shake, move.shake);
  }

  private resolveEnemyStrike(enemy: Enemy, move: MoveDef): void {
    if (this.courier.hurtBy(move, move.damage, enemy.x)) {
      this.state.hp = this.courier.hp;
      this.events.push({ type: 'sfx', name: 'hurt' });
      if (this.shakeEnabled) this.shake = Math.max(this.shake, move.shake);
    }
  }

  // -------------------------------------------------------------------------
  // Triggers, camera, clock
  // -------------------------------------------------------------------------

  private updateTriggers(): void {
    if (this.pendingDialog || this.wave) return;
    for (const t of this.config.triggers ?? []) {
      if (this.firedTriggers.has(t.id)) continue;
      if (this.courier.x < t.x[0] || this.courier.x > t.x[1]) continue;
      if (!this.act.triggerRequires.get(t.id)!(this.state)) continue;
      this.firedTriggers.add(t.id);
      this.courier.dismount();
      this.pendingDialog = t.dialogId;
      return;
    }
  }

  private updateCamera(): void {
    const lock = this.wave?.lock;
    if (lock) {
      this.cameraX = lock.min;
      return;
    }
    const target = this.courier.x - CAMERA_LEAD;
    const maxCam = Math.max(0, this.config.length - BASE_WIDTH);
    this.cameraX = Math.min(Math.max(target, 0), maxCam);
  }

  private snapCamera(): void {
    this.updateCamera();
    this.prevCameraX = this.cameraX;
  }

  private updateClock(): void {
    if (!timerRunning(this.state)) return;
    this.state.timeMinutes += 1 / TICKS_PER_GAME_MINUTE;
    if (this.state.timeMinutes >= MIDNIGHT_MINUTES) this.events.push({ type: 'timeUp' });
  }

  /** Current courier-app objective and the x it points to. */
  currentObjective(): { text: string; targetX: number } | null {
    const list = this.config.objectives ?? [];
    for (const [i, o] of list.entries()) {
      if (this.act.objectiveDone[i]!(this.state)) continue;
      const targetX = typeof o.target === 'number' ? o.target : this.config.interactables.find((it) => it.id === o.target)?.x ?? 0;
      return { text: o.text, targetX };
    }
    return null;
  }

  /**
   * Tutorial acts never punish death (02 §8.1): full HP, back a little before
   * the fight, money and flags kept; an unfinished fight starts over.
   */
  respawnSoft(): void {
    const c = this.courier;
    if (this.wave) {
      for (const e of this.wave.enemies) {
        this.enemies.splice(this.enemies.indexOf(e), 1);
      }
      const key = this.wave.wave.id ?? this.wave.wave.triggerX ?? 0;
      this.startedWaves.delete(key);
      const waveId = this.wave.wave.id;
      this.wave = null;
      c.x = Math.max(8, c.x - 40);
      if (waveId) this.beginWave(this.config.waves.find((w) => w.id === waveId)!, c.x);
    }
    c.hp = 100;
    this.state.hp = 100;
    c.setPhase('idle');
    c.invuln = 60;
    c.z = 0;
    c.vz = 0;
    this.events.length = 0;
  }
}
