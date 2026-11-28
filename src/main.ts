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
import { CombatSystem, type HitResult } from './systems/CombatSystem';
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

  constructor() {
    const canvas = document.getElementById('game') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('canvas #game не найден');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D недоступен');
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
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
    // Фокус клавиатуры на канвасе (иначе Enter/стрелки не доходят)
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
    this.courier = new Courier({ id: 'courier', x: 8, y: 140, hp: 100, hunger: this.save.hunger });
    this.courier.stamina = this.save.stamina;
    this.enemies = [];
    this.civilians = [];
    this.boss = null;
    this.firedWaves.clear();
    this.openedDialogs.clear();
    this.finaleOpened = false;
    this.drunkAfterOpened = false;
    this.collectorAfterOpened = false;
    for (let i = 0; i < 3; i++) {
      this.civilians.push(new Civilian(`c${i}`, 120 + i * 160, 150, i % 2 === 0 ? 1 : -1));
    }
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
    if (this.dialog.choices.length > 0) return;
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

  /** Оглушение/отброс врага по результату удара. */
  private applyHitFeedback(hit: HitResult): void {
    const enemy = this.enemies.find((e) => e.id === hit.targetId);
    if (enemy) {
      enemy.stun(hit.hitstun / 60);
      if (hit.knockdown) enemy.stun(1.0);
    }
  }

  private update(dt: number): void {
    this.pollGamepad();
    if (this.mode === 'title') {
      if (this.input.wasPressed('UP')) this.titleSelected = Math.max(0, this.titleSelected - 1);
      if (this.input.wasPressed('DOWN')) this.titleSelected = Math.min(2, this.titleSelected + 1);
      if (this.input.wasPressed('CONFIRM') || this.input.wasPressed('ATTACK')) {
        this.audio.unlock();
        this.newGame();
      }
    } else if (this.mode === 'play') {
      this.updatePlay(dt);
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
    const atEnd = this.dialog.lineIndex >= this.dialog.lines.length - 1;
    const advance = this.input.wasPressed('CONFIRM') || this.input.wasPressed('INTERACT') || this.input.wasPressed('ATTACK');
    if (advance) {
      if (atEnd && this.dialog.choices.length > 0) this.chooseDialog();
      else this.advanceDialog();
      return;
    }
    if (this.dialog.choices.length > 0 && atEnd) {
      if (this.input.wasPressed('UP')) this.dialog.selected = Math.max(0, this.dialog.selected - 1);
      if (this.input.wasPressed('DOWN')) {
        this.dialog.selected = Math.min(this.dialog.choices.length - 1, this.dialog.selected + 1);
      }
    }
  }

  private updatePlay(dt: number): void {
    const act = ACTS[this.save.currentAct];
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
    this.camera.follow(this.courier.state.x);

    if (this.input.wasPressed('ATTACK')) {
      const hits = this.combat.resolve(this.courier, this.targets(), 'jab');
      if (hits.length) {
        this.audio.playSfx('hit');
        for (const h of hits) this.applyHitFeedback(h);
      }
    }
    if (this.input.wasPressed('HEAVY')) {
      const hits = this.combat.resolve(this.courier, this.targets(), 'boxSwing');
      this.audio.playSfx('box');
      for (const h of hits) this.applyHitFeedback(h);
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

    // уборка мёртвых врагов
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

    // победа над пьяным задирой → after-узел
    if (!this.drunkAfterOpened && this.enemies.some((e) => e.type === 'DRUNK' && !e.alive)) {
      this.drunkAfterOpened = true;
      this.openDialog('dlg_act0_drunk_after');
    }

    // финал смены после третьего заказа
    if (this.save.currentAct === 0 && this.save.flags['act0_order3_done'] && !this.finaleOpened) {
      this.finaleOpened = true;
      this.openDialog('dlg_act0_finale');
    }

    if (this.input.wasPressed('INTERACT')) {
      const near = act.interactables.find((it) => Math.abs(it.x - this.courier.state.x) < 28);
      // воспоминание по предмету/месту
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

    // таймер (кроме Акта 0)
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
          continue; // фаза внедорожника — отдельная логика (T2-20, позже)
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
      return;
    }

    this.renderWorld(ctx);
    renderHUD(ctx, this.save);

    if (this.mode === 'play') {
      const act = ACTS[this.save.currentAct];
      const near = act.interactables.find(
        (it) =>
          Math.abs(it.x - this.courier.state.x) < 28 && it.dialogId && !this.openedDialogs.has(it.dialogId),
      );
      if (near) renderHint(ctx, 'E — взаимодействовать');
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
  }

  private renderWorld(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(-Math.floor(this.camera.x), 0);

    ctx.fillStyle = '#191d2b';
    for (let x = 0; x < this.camera.levelLength; x += 80) ctx.fillRect(x, 0, 48, 96);
    ctx.fillStyle = '#2a3040';
    ctx.fillRect(0, 150, this.camera.levelLength, 30);

    for (const c of this.civilians) {
      if (c.alive) {
        ctx.fillStyle = '#70a1ff';
        ctx.fillRect(c.state.x - 6, c.state.y - 20, 12, 20);
      }
    }
    // маркеры интерактивов
    const act = ACTS[this.save.currentAct];
    for (const it of act.interactables) {
      if (it.dialogId && !this.openedDialogs.has(it.dialogId)) {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(it.x - 2, 132, 4, 16);
      }
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = '#ff4757';
      ctx.fillRect(e.state.x - 6, e.state.y - 20, 12, 20);
    }
    if (this.boss && this.boss.alive) {
      ctx.fillStyle = '#ff7b00';
      ctx.fillRect(this.boss.state.x - 10, this.boss.state.y - 28, 20, 28);
    }
    ctx.fillStyle = '#ff7b00';
    ctx.fillRect(this.courier.state.x - 6, this.courier.state.y - 22, 12, 22);
    ctx.fillStyle = '#dfe6e9';
    ctx.fillRect(this.courier.state.x - 4, this.courier.state.y - 18, 8, 6);

    ctx.restore();
  }
}

const game = new Game();
game.start();
