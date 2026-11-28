import { GameLoop } from './core/GameLoop';
import { InputManager, mapGamepadButton, mapKeyboard } from './core/InputManager';
import { Camera, integerScale, VIEW_H, VIEW_W } from './core/Camera';
import { AudioSystem } from './core/AudioSystem';
import { createDefaultSaveState, type SaveState } from './contracts/save-state';
import { DialogsFileSchema } from './contracts/dialog';
import { ActConfigSchema, type ActConfig } from './contracts/act-config';
import { MemoriesFileSchema } from './contracts/memory';
import { EventBus } from './contracts/events';
import type { Actor } from './entities/Actor';
import { Courier } from './entities/Courier';
import { Enemy } from './entities/EnemyAI';
import { Civilian } from './entities/CivilianAI';
import { Boss } from './entities/Boss';
import { CombatSystem, COMBO_WINDOW, type HitResult, type AttackType } from './systems/CombatSystem';
import { DialogSystem } from './systems/DialogSystem';
import { QuestSystem } from './systems/QuestSystem';
import { TimerSystem } from './systems/TimerSystem';
import { KarmaSystem, dynamicSpawn } from './systems/KarmaSystem';
import { MemorySystem } from './systems/MemorySystem';
import { CutscenePlayer } from './systems/Cutscene';
import {
  renderTitle,
  renderDeath,
  renderGameOverTimer,
  renderHint,
  renderHUD,
  renderDialogBox,
  renderChoices,
} from './ui';

import dialogsRaw from '../content/dialogs.json';
import memoriesRaw from '../content/memories.json';
import act0Raw from '../content/acts/act0.json';
import act1Raw from '../content/acts/act1.json';
import act2Raw from '../content/acts/act2.json';
import act3Raw from '../content/acts/act3.json';
import act4Raw from '../content/acts/act4.json';
import act5Raw from '../content/acts/act5.json';
import act6Raw from '../content/acts/act6.json';

type Mode = 'title' | 'play' | 'dialog' | 'cutscene' | 'death' | 'gameover';

interface DialogState {
  nodeId: string;
  lines: ReturnType<DialogSystem['visibleLines']>;
  lineIndex: number;
  choices: ReturnType<DialogSystem['availableChoices']>;
  selected: number;
}

const ACTS: ActConfig[] = [act0Raw, act1Raw, act2Raw, act3Raw, act4Raw, act5Raw, act6Raw].map(
  (raw) => ActConfigSchema.parse(raw),
);

const DIALOGS = DialogsFileSchema.parse(dialogsRaw);
const COMBO_SEQUENCE: AttackType[] = ['jab', 'straight', 'lowKick'];

class Game {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input = new InputManager();
  private readonly bus = new EventBus();
  private readonly audio = new AudioSystem();
  private readonly combat = new CombatSystem();
  private readonly karma = new KarmaSystem();
  private readonly dialogs = new DialogSystem(DIALOGS, this.bus);
  private readonly quest = new QuestSystem(ACTS, DIALOGS, this.bus);
  private readonly timer = new TimerSystem(this.bus);
  private readonly memory = new MemorySystem(MemoriesFileSchema.parse(memoriesRaw), this.bus);

  private save: SaveState = createDefaultSaveState();
  private mode: Mode = 'title';
  private camera!: Camera;
  private courier!: Courier;
  private enemies: Enemy[] = [];
  private civilians: Civilian[] = [];
  private boss: Boss | null = null;
  private dialog: DialogState | null = null;
  private cutscene: CutscenePlayer | null = null;
  private firedWaves = new Set<number>();
  private deathTimer = 0;
  private titleSelected = 0;
  private openedDialogs = new Set<string>();
  private finaleOpened = false;
  private drunkAfterOpened = false;
  private collectorAfterOpened = false;

  // бой
  private comboIndex = 0;
  private comboWindow = 0;
  private hitstop = 0;
  private swingTimer = 0;
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  private mandarins: { x: number; y: number; taken: boolean }[] = [];
  private fade = 1;
  private actCardTimer = 0;

  // атмосфера
  private snow: { x: number; y: number; vy: number; wind: number }[] = [];

  constructor() {
    const canvas = document.getElementById('game') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('canvas #game не найден');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D недоступен');
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < 70; i++) {
      this.snow.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, vy: 8 + Math.random() * 18, wind: 2 + Math.random() * 6 });
    }
    this.bindInput();
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
      for (const a of mapKeyboard(e.code)) this.input.press(a);
      if (e.code === 'Enter' || e.code === 'KeyE') this.audio.unlock();
    });
    window.addEventListener('keyup', (e) => {
      for (const a of mapKeyboard(e.code)) this.input.release(a);
    });
  }

  private pollGamepad(): void {
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad) continue;
      for (let i = 0; i < pad.buttons.length; i++) {
        for (const a of mapGamepadButton(i)) {
          if (pad.buttons[i].pressed) this.input.press(a);
        }
      }
    }
  }

  start(): void {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    const canvas = this.ctx.canvas;
    canvas.tabIndex = 0;
    canvas.style.outline = 'none';
    canvas.focus();
    window.addEventListener('pointerdown', () => canvas.focus());
    const loop = new GameLoop({
      tick: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });
    loop.start();
  }

  private resize(): void {
    const scale = integerScale(window.innerWidth, window.innerHeight);
    const canvas = this.ctx.canvas;
    canvas.style.width = `${VIEW_W * scale}px`;
    canvas.style.height = `${VIEW_H * scale}px`;
  }

  private newGame(): void {
    this.save = createDefaultSaveState();
    this.loadAct(0);
    this.mode = 'play';
  }

  private loadAct(n: number): void {
    const act = ACTS[n];
    this.camera = new Camera(act.length);
    this.courier = new Courier({ id: 'courier', x: 8, y: 145, hp: 100, hunger: this.save.hunger });
    this.courier.stamina = this.save.stamina;
    this.enemies = [];
    this.civilians = [];
    this.boss = null;
    this.firedWaves.clear();
    this.openedDialogs.clear();
    this.finaleOpened = false;
    this.drunkAfterOpened = false;
    this.collectorAfterOpened = false;
    for (let i = 0; i < 6; i++) {
      this.civilians.push(new Civilian(`c${i}`, 150 + i * 150, 124 + Math.random() * 28, i % 2 === 0 ? 1 : -1));
    }
    // мандарины по улице (дроп еды), разбросаны по длине и глубине
    this.mandarins = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      this.mandarins.push({ x: 200 + (i * act.length) / count, y: 126 + (i % 3) * 14, taken: false });
    }
    this.fade = 1;
    this.actCardTimer = 2.0;
    this.camera.follow(8);
    this.save = { ...this.save, hp: 100, currentAct: n, checkpoint: { act: n, x: 0 } };
    this.timer.start(this.save.timeMinutes);
    const mem = this.memory.tryTrigger(this.save, n, { type: 'auto' });
    if (mem) this.openMemory(mem.id);
  }

  private openMemory(id: string): void {
    const scene = this.memory.get(id);
    if (!scene) return;
    this.cutscene = new CutscenePlayer(scene.lines);
    this.mode = 'cutscene';
  }

  private openDialog(nodeId: string): void {
    const node = this.dialogs.getNode(nodeId);
    if (!node) return;
    this.dialog = {
      nodeId,
      lines: this.dialogs.visibleLines(node, this.save),
      lineIndex: 0,
      choices: this.dialogs.availableChoices(node, this.save),
      selected: 0,
    };
    this.mode = 'dialog';
    this.dialogs.start(nodeId);
  }

  private advanceDialog(): void {
    if (!this.dialog) return;
    const node = this.dialogs.getNode(this.dialog.nodeId)!;
    if (this.dialog.lineIndex < this.dialog.lines.length - 1) {
      this.dialog.lineIndex++;
      return;
    }
    if (this.dialog.choices.length > 0) {
      // показать выборы (lineIndex = lines.length)
      this.dialog.lineIndex = this.dialog.lines.length;
      return;
    }
    this.closeDialog(node.onEnd);
  }

  private chooseDialog(): void {
    if (!this.dialog) return;
    const choice = this.dialog.choices[this.dialog.selected];
    if (!choice) return;
    const res = this.dialogs.choose(this.save, this.dialog.nodeId, choice.id);
    this.save = res.save;
    this.dialog = null;
    if (res.next) this.openDialog(res.next);
    else this.mode = 'play';
  }

  private closeDialog(onEnd: string | null | undefined): void {
    if (!this.dialog) return;
    this.save = this.dialogs.complete(this.save, this.dialog.nodeId);
    this.dialog = null;
    this.mode = 'play';
    this.runOnEnd(onEnd);
  }

  private runOnEnd(hook: string | null | undefined): void {
    if (!hook) return;
    if (hook.startsWith('act_transition(')) {
      const n = Number(hook.match(/\d+/)?.[0]);
      this.save = this.quest.actTransition(this.save, n);
      this.loadAct(n);
    } else if (hook.startsWith('dlg_')) {
      this.openDialog(hook);
      if (hook === 'dlg_collector_act1') this.spawnBoss('BOSS_COLLECTOR');
    } else if (hook === 'heat_ping') {
      this.karma.recordViolation();
    }
  }

  private spawnBoss(type: 'BOSS_COLLECTOR'): void {
    this.boss = new Boss('boss_act1', type, this.courier.state.x + 60, this.courier.state.y);
  }

  private update(dt: number): void {
    this.pollGamepad();

    // снег (независимо от режима)
    for (const f of this.snow) {
      f.y += f.vy * dt;
      f.x += f.wind * dt;
      if (f.y > VIEW_H) {
        f.y = 0;
        f.x = Math.random() * VIEW_W;
      }
      if (f.x > VIEW_W) f.x -= VIEW_W;
    }

    if (this.actCardTimer > 0) this.actCardTimer -= dt;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * 1.6);

    if (this.mode === 'title') {
      if (this.input.wasPressed('UP')) this.titleSelected = Math.max(0, this.titleSelected - 1);
      if (this.input.wasPressed('DOWN')) this.titleSelected = Math.min(2, this.titleSelected + 1);
      if (this.input.wasPressed('CONFIRM') || this.input.wasPressed('ATTACK')) {
        this.audio.unlock();
        this.newGame();
      }
    } else if (this.mode === 'play') {
      if (this.actCardTimer <= 0) this.updatePlay(dt);
    } else if (this.mode === 'dialog') {
      this.updateDialog();
    } else if (this.mode === 'cutscene') {
      if (this.input.wasPressed('CONFIRM') || this.input.wasPressed('INTERACT')) {
        if (this.cutscene && this.cutscene.advance() === null) {
          this.cutscene = null;
          this.mode = 'play';
        }
      }
    } else if (this.mode === 'death') {
      this.deathTimer += dt;
      if (this.deathTimer > 0.3 && this.input.wasPressed('CONFIRM')) {
        this.loadAct(this.save.currentAct);
        this.mode = 'play';
      }
    } else if (this.mode === 'gameover') {
      if (this.input.wasPressed('CONFIRM')) {
        this.loadAct(this.save.currentAct);
        this.mode = 'play';
      }
    }

    this.input.endFrame();
  }

  private updateDialog(): void {
    if (!this.dialog) return;
    const showingChoices = this.dialog.lineIndex >= this.dialog.lines.length;
    const advance = this.input.wasPressed('CONFIRM') || this.input.wasPressed('INTERACT') || this.input.wasPressed('ATTACK');
    if (advance) {
      if (showingChoices && this.dialog.choices.length > 0) this.chooseDialog();
      else this.advanceDialog();
      return;
    }
    if (showingChoices && this.dialog.choices.length > 0) {
      if (this.input.wasPressed('UP')) this.dialog.selected = Math.max(0, this.dialog.selected - 1);
      if (this.input.wasPressed('DOWN')) {
        this.dialog.selected = Math.min(this.dialog.choices.length - 1, this.dialog.selected + 1);
      }
    }
  }

  private nextComboMove(): AttackType {
    if (this.comboWindow > 0) this.comboIndex = (this.comboIndex + 1) % COMBO_SEQUENCE.length;
    else this.comboIndex = 0;
    this.comboWindow = COMBO_WINDOW;
    return COMBO_SEQUENCE[this.comboIndex];
  }

  private updatePlay(dt: number): void {
    // хитстоп замораживает мир на N кадров
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }

    const act = ACTS[this.save.currentAct];
    this.courier.sprinting = this.input.isDown('SPRINT');
    // прыжок (ось Z)
    if (this.input.wasPressed('JUMP') && this.courier.state.z <= 0) {
      this.courier.state.vz = 230;
    }
    this.courier.state.vz -= 500 * dt;
    this.courier.move(
      {
        left: this.input.isDown('LEFT'),
        right: this.input.isDown('RIGHT'),
        up: this.input.isDown('UP'),
        down: this.input.isDown('DOWN'),
      },
      dt,
    );
    this.courier.state.x = Math.max(0, Math.min(act.length - 8, this.courier.state.x));
    this.courier.state.y = Math.max(act.walkBoundsY[0], Math.min(act.walkBoundsY[1], this.courier.state.y));
    if (this.courier.state.z <= 0) {
      this.courier.state.z = 0;
      this.courier.state.vz = 0;
    }
    this.camera.follow(this.courier.state.x);
    if (this.swingTimer > 0) this.swingTimer -= dt;

    if (this.comboWindow > 0) this.comboWindow--;

    if (this.input.wasPressed('ATTACK')) {
      const move = this.courier.state.z > 0 ? 'jumpKick' : this.nextComboMove();
      const hits = this.combat.resolve(this.courier, this.targets(), move);
      if (hits.length) {
        this.audio.playSfx('hit');
        for (const h of hits) this.applyHitFeedback(h);
      }
    }
    if (this.input.wasPressed('HEAVY')) {
      const hits = this.combat.resolve(this.courier, this.targets(), 'boxSwing');
      this.audio.playSfx('box');
      for (const h of hits) this.applyHitFeedback(h);
      this.swingTimer = 0.25;
      // короб задевает и прохожих (docs/02 §6.2)
      for (const c of this.civilians) {
        if (c.alive && Math.abs(c.state.x - this.courier.state.x) < 40 && Math.abs(c.state.y - this.courier.state.y) <= 12) {
          const money = c.knock();
          this.save = this.applyCivilianHit(this.save, money);
        }
      }
      this.hitstop = 4;
    }

    this.spawnWaves(act);

    for (const e of this.enemies) {
      e.updateAI(dt, this.courier.state.x, this.courier.state.y, false);
      const dmg = e.attackDamage();
      if (dmg > 0) this.damagePlayer(dmg);
    }
    if (this.boss) {
      this.boss.updateAI(dt, this.courier.state.x, this.courier.state.y, true);
      const dmg = this.boss.attackDamage();
      if (dmg > 0) this.damagePlayer(dmg);
    }
    this.combat.tick();

    this.enemies = this.enemies.filter((e) => e.alive);
    if (this.boss && !this.boss.alive) {
      const type = this.boss.spec.type;
      this.boss = null;
      if (type === 'BOSS_COLLECTOR' && !this.collectorAfterOpened) {
        this.collectorAfterOpened = true;
        this.openDialog('dlg_collector_act1_after');
      }
    }

    const combatNear = this.enemies.some((e) => Math.abs(e.state.x - this.courier.state.x) < 80);
    for (const c of this.civilians) {
      c.updateAI(dt, combatNear);
      c.bounce(0, act.length - 16);
    }

    if (!this.drunkAfterOpened && this.enemies.some((e) => e.type === 'DRUNK' && !e.alive)) {
      this.drunkAfterOpened = true;
      this.openDialog('dlg_act0_drunk_after');
    }

    if (this.save.currentAct === 0 && this.save.flags['act0_order3_done'] && !this.finaleOpened) {
      this.finaleOpened = true;
      this.openDialog('dlg_act0_finale');
    }

    if (this.input.wasPressed('INTERACT')) {
      const near = act.interactables.find((it) => Math.abs(it.x - this.courier.state.x) < 28);
      const mem = this.memory.tryTrigger(this.save, this.save.currentAct, {
        type: near ? 'interactable' : 'auto',
        id: near?.id,
      });
      if (mem) {
        this.openMemory(mem.id);
        return;
      }
      if (near?.dialogId && !this.openedDialogs.has(near.dialogId)) {
        this.openedDialogs.add(near.dialogId);
        this.openDialog(near.dialogId);
        return;
      }
      const triggered = this.quest.update(this.save, this.courier.state.x, near?.id);
      if (triggered.length) this.openDialog(triggered[0]);
    } else {
      const triggered = this.quest.update(this.save, this.courier.state.x);
      if (triggered.length) this.openDialog(triggered[0]);
    }

    // голод убывает (Акты I+), мандарины подбираются
    if (this.save.currentAct > 0) {
      this.courier.hunger = Math.max(0, this.courier.hunger - (dt / 30) * (100 / 45));
    }
    for (const m of this.mandarins) {
      if (!m.taken && Math.abs(m.x - this.courier.state.x) < 14) {
        m.taken = true;
        this.courier.hunger = Math.min(100, this.courier.hunger + 15);
        this.courier.state.hp = Math.min(100, this.courier.state.hp + 20);
        this.audio.playSfx('cash');
      }
    }
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt;
    }

    if (this.save.currentAct > 0) {
      this.save = this.timer.tick(this.save, dt);
      if (this.timer.checkFail(this.save, false)) {
        this.mode = 'gameover';
        return;
      }
    }

    this.save = {
      ...this.save,
      hp: this.courier.state.hp,
      stamina: this.courier.stamina,
      hunger: this.courier.hunger,
    };
  }

  private applyCivilianHit(save: SaveState, money: number): SaveState {
    this.karma.recordViolation();
    return {
      ...save,
      money: save.money + money,
      karma: Math.max(-100, save.karma - 10),
      policeHeat: Math.min(3, save.policeHeat + 1),
    };
  }

  private applyHitFeedback(hit: HitResult): void {
    const enemy = this.enemies.find((e) => e.id === hit.targetId);
    if (enemy) {
      if (hit.knockdown) enemy.knockDown();
      else enemy.stun(hit.hitstun / 60);
      this.spawnHit(enemy.state.x, enemy.state.y - 10, '#ffd166');
    }
  }

  private spawnHit(x: number, y: number, color: string): void {
    for (let i = 0; i < 5; i++) {
      this.particles.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60, life: 0.3, color });
    }
  }

  private targets(): Actor[] {
    const t: Actor[] = [...this.enemies];
    if (this.boss) t.push(this.boss);
    return t;
  }

  private spawnWaves(act: ActConfig): void {
    for (let i = 0; i < act.waves.length; i++) {
      const wave = act.waves[i];
      if (this.firedWaves.has(i) || this.courier.state.x < wave.triggerX) continue;
      this.firedWaves.add(i);
      for (const s of wave.spawns) {
        if (s.type === 'DYNAMIC_BY_HEAT') {
          const count = dynamicSpawn(this.save.policeHeat);
          for (let k = 0; k < count; k++) {
            this.enemies.push(new Enemy(`pps_${i}_${k}`, 'PPS', this.courier.state.x + s.offsetX + k * 20, s.y));
          }
        } else if (s.type === 'SUV') {
          continue;
        } else if (s.type.startsWith('BOSS_')) {
          this.boss = new Boss(`boss_${i}`, s.type as never, this.courier.state.x + s.offsetX, s.y);
        } else {
          this.enemies.push(new Enemy(`e_${i}_${s.type}`, s.type as never, this.courier.state.x + s.offsetX, s.y));
        }
      }
    }
  }

  private damagePlayer(dmg: number): void {
    if (this.combat.isInvulnerable('courier')) return;
    this.courier.takeDamage(dmg);
    this.spawnHit(this.courier.state.x, this.courier.state.y - 12, '#ff4757');
    this.audio.playSfx('hit_heavy');
    if (!this.courier.alive) {
      this.mode = 'death';
      this.deathTimer = 0;
    }
  }

  private render(_alpha: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#0d1326';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (this.mode === 'title') {
      renderTitle(ctx, ['НОВАЯ ИГРА', 'ПРОДОЛЖИТЬ', 'НАСТРОЙКИ'], this.titleSelected);
      renderHint(ctx, '↑↓ — выбор · ENTER — начать');
      this.renderSnow(ctx);
      return;
    }

    this.renderWorld(ctx);
    this.renderSnow(ctx);
    renderHUD(ctx, this.save);

    if (this.mode === 'play') {
      const act = ACTS[this.save.currentAct];
      const near = act.interactables.find(
        (it) => Math.abs(it.x - this.courier.state.x) < 28 && it.dialogId && !this.openedDialogs.has(it.dialogId),
      );
      if (near) renderHint(ctx, 'E — взаимодействовать');
      if (this.save.currentAct === 0) {
        ctx.font = '8px monospace';
        ctx.fillStyle = '#dfe6e9';
        ctx.fillText('Смена: доставь 3 заказа (жёлтые метки → E)', 6, 18);
      }
    }

    if (this.mode === 'dialog' && this.dialog) {
      const lines = this.dialog.lines;
      if (this.dialog.lineIndex < lines.length) {
        const line = lines[this.dialog.lineIndex];
        renderDialogBox(ctx, { speaker: line.speaker, text: line.text });
      } else if (this.dialog.choices.length > 0) {
        renderDialogBox(ctx, { speaker: '—', text: 'Выбери:' });
        renderChoices(ctx, this.dialog.choices.map((c) => c.text), this.dialog.selected);
      }
    }
    if (this.mode === 'cutscene' && this.cutscene) {
      const line = this.cutscene.current();
      if (line) renderDialogBox(ctx, { speaker: line.speaker, text: line.text });
    }
    if (this.mode === 'death') {
      renderDeath(ctx);
      renderHint(ctx, 'ENTER — заново');
    }
    if (this.mode === 'gameover') {
      renderGameOverTimer(ctx);
      renderHint(ctx, 'ENTER — заново');
    }

    // отсечка акта — титульная карточка
    if (this.actCardTimer > 0) {
      ctx.globalAlpha = Math.min(1, this.actCardTimer / 0.5);
      ctx.fillStyle = '#06080f';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#ff7b00';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ACTS[this.save.currentAct].title, VIEW_W / 2, VIEW_H / 2 - 6);
      ctx.fillStyle = '#dfe6e9';
      ctx.font = '8px monospace';
      ctx.fillText('Москва · новогодняя ночь', VIEW_W / 2, VIEW_H / 2 + 8);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    // затухание
    if (this.fade > 0) {
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = this.fade;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalAlpha = 1;
    }
  }

  private renderSnow(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#dfe6e9';
    for (const f of this.snow) ctx.fillRect(Math.floor(f.x), Math.floor(f.y), 1, 2);
  }

  private renderWorld(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // дальний параллакс-слой (движется медленнее камеры)
    const far = Math.floor(this.camera.x * 0.4);
    ctx.fillStyle = '#10162a';
    for (let x = -(far % 64); x < VIEW_W; x += 64) {
      ctx.fillRect(x, 0, 40, 96);
      ctx.fillStyle = '#ffd166';
      for (let wy = 8; wy < 88; wy += 16) {
        for (let wx = 6; wx < 34; wx += 12) ctx.fillRect(x + wx, wy, 4, 4);
      }
      ctx.fillStyle = '#10162a';
    }

    ctx.translate(-Math.floor(this.camera.x), 0);

    // ближние здания
    ctx.fillStyle = '#191d2b';
    for (let x = 0; x < this.camera.levelLength; x += 80) ctx.fillRect(x, 0, 48, 96);
    ctx.fillStyle = '#2a3040';
    ctx.fillRect(0, 156, this.camera.levelLength, 24);

    // маркеры интерактивов
    const act = ACTS[this.save.currentAct];
    ctx.fillStyle = '#ffd166';
    for (const it of act.interactables) {
      if (it.dialogId && !this.openedDialogs.has(it.dialogId)) ctx.fillRect(it.x - 2, 138, 4, 16);
    }

    // мандарины
    ctx.fillStyle = '#ffa502';
    for (const m of this.mandarins) {
      if (!m.taken) ctx.fillRect(m.x - 3, m.y - 3, 6, 6);
    }

    // сущности с сортировкой по глубине (y)
    interface Entity {
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
      alpha: number;
    }
    const entities: Entity[] = [];
    for (const c of this.civilians) {
      if (c.alive) entities.push({ x: c.state.x - 6, y: c.state.y - 20, w: 12, h: 20, color: '#70a1ff', alpha: 1 });
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.knockedDown) {
        entities.push({ x: e.state.x - 8, y: 150, w: 16, h: 6, color: '#ff4757', alpha: 1 });
      } else {
        entities.push({
          x: e.state.x - 6,
          y: e.state.y - 20,
          w: 12,
          h: 20,
          color: e.type === 'PPS' ? '#3742fa' : '#ff4757',
          alpha: e.aiState === 'hitstun' ? 0.6 : 1,
        });
      }
    }
    if (this.boss && this.boss.alive) {
      entities.push({
        x: this.boss.state.x - 10,
        y: this.boss.state.y - 28,
        w: 20,
        h: 28,
        color: this.boss.inWindow ? '#ffb84d' : '#ff7b00',
        alpha: 1,
      });
    }
    entities.push({
      x: this.courier.state.x - 6,
      y: this.courier.state.y - 22 - this.courier.state.z,
      w: 12,
      h: 22,
      color: '#ff7b00',
      alpha: this.combat.isInvulnerable('courier') ? 0.4 : 1,
    });

    entities.sort((a, b) => a.y - b.y);
    for (const e of entities) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000000';
      ctx.fillRect(e.x, 156, e.w, 3);
      ctx.globalAlpha = e.alpha;
      ctx.fillStyle = e.color;
      ctx.fillRect(e.x, e.y, e.w, e.h);
    }
    ctx.globalAlpha = 1;

    // замах коробом
    if (this.swingTimer > 0) {
      const dir = this.courier.state.facing;
      ctx.fillStyle = '#ffb84d';
      ctx.fillRect(this.courier.state.x + (dir > 0 ? 4 : -28), this.courier.state.y - 16 - this.courier.state.z, 24, 12);
    }

    // телеграф босса (красная полоса на замахе)
    if (this.boss && this.boss.alive && this.boss.phaseState === 'telegraph') {
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(this.boss.state.x - 12, this.boss.state.y - 36, 24, 4);
    }

    // частицы ударов
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }
}

const game = new Game();
game.start();
