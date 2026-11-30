import { GameLoop } from './core/GameLoop';
import { InputManager, mapGamepadButton, mapKeyboard } from './core/InputManager';
import { BUFFER_H, BUFFER_W, Camera, displaySize, RENDER_SCALE, VIEW_H, VIEW_W } from './core/Camera';
import { AudioSystem } from './core/AudioSystem';
import { SaveSystem } from './core/SaveSystem';
import { createDefaultSaveState, type SaveState } from './contracts/save-state';
import { DialogsFileSchema } from './contracts/dialog';
import { ActConfigSchema, type ActConfig } from './contracts/act-config';
import { MemoriesFileSchema } from './contracts/memory';
import { ObjectsFileSchema, type WorldObject } from './contracts/objects';
import { EventBus } from './contracts/events';
import type { Actor } from './entities/Actor';
import { Courier } from './entities/Courier';
import { Enemy } from './entities/EnemyAI';
import type { BossType, EnemyType } from './entities/enemyDefs';
import { Civilian, type CivilianKind } from './entities/CivilianAI';
import { Boss } from './entities/Boss';
import { CombatSystem, COMBO_WINDOW, MOVES, canDodgeCancel, type HitResult, type AttackType, type CombatEvent } from './systems/CombatSystem';
import { DialogSystem } from './systems/DialogSystem';
import { QuestSystem } from './systems/QuestSystem';
import { TimerSystem } from './systems/TimerSystem';
import { KarmaSystem, dynamicSpawn, isRageUnlocked, resolveEnding } from './systems/KarmaSystem';
import { arrestOptions, resolveArrest, type ArrestChoice } from './systems/Arrest';
import { evaluateAchievements, ACHIEVEMENTS as ACHIEVEMENTS_CACHE } from './systems/Achievements';
import { resolveBump } from './entities/interactions';
import { MemorySystem } from './systems/MemorySystem';
import { firstUsableItem, ITEM_EFFECTS } from './systems/Items';
import { CutscenePlayer } from './systems/Cutscene';
import { MusicLoop } from './systems/MusicLoop';
import { TimurAlly } from './entities/TimurAlly';
import { VEHICLE_SPEED } from './entities/Vehicle';
import {
  renderTitle,
  renderDeath,
  renderGameOverTimer,
  renderHint,
  renderHUD,
  renderDialogBox,
  renderChoices,
  renderEnding,
  renderPause,
  renderSettings,
  renderActSelect,
  renderControls,
  CONTROLS_ROWS,
  renderGallery,
  renderPhone,
  renderArrest,
  renderAchievements,
  typewriter,
  drawText,
  drawPixText,
  formatMoney,
  COLORS,
  type SettingsState,
} from './ui';
import { drawActBackground, drawAlly, drawBoss, drawBreakable, drawCivilian, drawCourier, drawEnemy, drawInteractable, drawMandarin, drawParkedCars, drawProps, drawShadow, type CourierPose } from './gfx/render';
import { preloadCharacterSheets, COURIER_SHEET } from './gfx/sprites/sheets';
import { computeAnimFrame } from './gfx/atlas';
import { resolveFootstep, stepSfx, type FootstepPose } from './systems/Footsteps';
import { drawBreath, renderAtmosphere, renderPostHudAtmosphere, type BreathActor } from './gfx/atmosphere';
import { isStreetAct, PARK_Y, ROAD_Y } from './gfx/palette';
import { preloadBackdrop } from './gfx/backdrops';
import { parkedCarAt } from './systems/parking';

import dialogsRaw from '../content/dialogs.json';
import memoriesRaw from '../content/memories.json';
import act0Raw from '../content/acts/act0.json';
import act1Raw from '../content/acts/act1.json';
import act2Raw from '../content/acts/act2.json';
import act3Raw from '../content/acts/act3.json';
import act4Raw from '../content/acts/act4.json';
import act5Raw from '../content/acts/act5.json';
import act6Raw from '../content/acts/act6.json';
import objectsRaw from '../content/objects.json';

type Mode =
  | 'title'
  | 'play'
  | 'pause'
  | 'dialog'
  | 'cutscene'
  | 'death'
  | 'gameover'
  | 'ending'
  | 'arrest'
  | 'actselect'
  | 'achievements'
  | 'gallery'
  | 'phone';

/** Пункты главного меню. */
const TITLE_ITEMS = ['НОВАЯ ИГРА', 'ПРОДОЛЖИТЬ', 'ВЫБОР АКТА', 'ДОСТИЖЕНИЯ', 'ВОСПОМИНАНИЯ', 'НАСТРОЙКИ'];
/** Флаги завершения предыдущего акта — для разблокировки «Выбора акта». */
const ACT_CLEAR_FLAGS: Record<number, string> = {
  1: 'act0_done',
  2: 'act1_collector_beaten',
  3: 'act2_done',
  4: 'act3_done',
  5: 'act4_done',
  6: 'act5_done',
};
/** Цель акта (журнал заданий). */
const ACT_OBJECTIVE: Record<number, string> = {
  1: 'Доберись до метро (Решала, ломбард)',
  2: 'Прорвись через метро к «Арбатской»',
  3: 'Пересеки Старый Арбат — найди посредника',
  4: 'Прорвись через Новый Арбат',
  5: 'Дойди до моста у Москва-Сити',
  6: 'Поднимись на 85-й этаж — спаси брата',
};
/** Музыка по актам (файлы .ogg в public/assets/audio/music). Добавляются по мере готовности. */
const ACT_MUSIC_FILE: Partial<Record<number, string>> = {
  0: 'bgm_shift.ogg',
  1: 'bgm_shift.ogg',
  2: 'bgm_shift.ogg',
};

/** Скорость печати реплик, символов/сек (typewriter). */
const DIALOG_CPS = 50;

/** Фоновые реплики болтающих прохожих (выбираются случайно при разговоре). */
const CHATTER = ['dlg_chat_0', 'dlg_chat_1', 'dlg_chat_2', 'dlg_chat_3', 'dlg_chat_4'];

/** Акт 0: таймер доставки (сек) и награды за заказы. */
const DELIVERY_TIME = 45;
const ORDER_VALUE: Record<string, number> = { ORDER1_DOOR: 300, ORDER2_DOOR: 500, ORDER3_DOOR: 700 };
const ORDER_COUNT = 3;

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
const OBJECTS = ObjectsFileSchema.parse(objectsRaw);
const COMBO_SEQUENCE: AttackType[] = ['jab', 'straight', 'lowKick'];
/** Насколько за краем кадра появляются бойцы: дошагивают в кадр. */
const SPAWN_MARGIN = 20;
/** Стартовая реплика ждёт, пока спавненный боец войдёт в кадр (~1.1 сек шага). */
const DIALOG_APPROACH_TIME = 1.1;
/** …или пока не сократит дистанцию до игрока, px. */
const DIALOG_APPROACH_DIST = 85;

class Game {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly input = new InputManager();
  private readonly bus = new EventBus();
  private readonly audio = new AudioSystem();
  private readonly combat: CombatSystem;
  private readonly music = new MusicLoop();
  private readonly karma = new KarmaSystem();
  private readonly dialogs = new DialogSystem(DIALOGS, this.bus);
  private readonly quest = new QuestSystem(ACTS, DIALOGS, this.bus);
  private readonly timer = new TimerSystem(this.bus);
  private readonly memory = new MemorySystem(MemoriesFileSchema.parse(memoriesRaw), this.bus);
  private readonly saves = new SaveSystem(window.localStorage);

  private save: SaveState = createDefaultSaveState();
  private mode: Mode = 'title';
  private titleScreen: 'main' | 'settings' | 'controls' = 'main';
  private settingsReturn: 'title' | 'pause' = 'title';
  private settings: SettingsState = { volume: 100, screenShake: true, flashes: true };
  private settingsSelected = 0;
  private questsOpen = false;
  private pauseSelected = 0;
  private camera!: Camera;
  private courier!: Courier;
  private enemies: Enemy[] = [];
  private civilians: Civilian[] = [];
  private boss: Boss | null = null;
  private objects: (WorldObject & { broken: boolean })[] = [];
  private timur: TimurAlly | null = null;
  private stolenBy = new Set<string>();
  private dialog: DialogState | null = null;
  private cutscene: CutscenePlayer | null = null;
  private firedWaves = new Set<number>();
  /** Кадры с момента спавна волны: реплика зоны ждёт, пока враг войдёт в кадр. */
  private actWavesJustSpawned = 0;
  /** Узлы, чья стартовая реплика уже отложена до подхода врага. */
  private readonly deferredDialogs = new Set<string>();
  private deathTimer = 0;
  private titleSelected = 0;
  private dialogLineTime = 0;
  private openedDialogs = new Set<string>();
  private finaleOpened = false;
  private drunkAfterOpened = false;
  /** Акт 0: пьяница добит в нокаут / успел убежать за кадр. */
  private drunkKnockedOut = false;
  private drunkFled = false;
  private collectorAfterOpened = false;
  /** Акт 0: сколько заказов доставлено и таймер текущей доставки, сек. */
  private deliveriesDone = 0;
  private orderDeadline = DELIVERY_TIME;

  // бой
  private comboIndex = 0;
  private comboWindow = 0;
  private hitstop = 0;
  private attackLock = 0; // кадров до следующей атаки (восстановление)
  private attackWindup = 0; // кадров до попадания текущего приёма (замах)
  private pendingMove: AttackType | null = null;
  /** Кадры с начала текущего приёма — для отмены в додж (docs/16 §2.4). */
  private attackElapsed = 0;
  /** Уклонение: остаток, кулдаун, направление (docs/16 §2.4). */
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDir: 1 | -1 = 1;
  /** Последний кадр цикла шага для синхронизации SFX (−1 — цикл не идёт). */
  private lastStepFrame = -1;
  /** Отложенный диалог после КО босса (freeze-frame, docs/16 §1.6). */
  private bossAfterDialog: string | null = null;
  /** Обучающая подсказка из диалогов (tutorial-хук), сек. */
  private tutorialText = '';
  private tutorialTimer = 0;
  /** Предыдущий уровень розыска — для сирены. */
  private lastHeat = 0;
  /** Кадры позы «боль» после получения урона. */
  private hurtTimer = 0;
  /** Заблокированная камера на время волны (docs/16 §5.2). */
  private cameraLockX: number | null = null;
  /** Режим, из которого открыт подэкран (возврат по ESC). */
  private returnMode: Mode = 'title';
  /** Выбор в подэкранах (галерея/достижения/выбор акта). */
  private subSelected = 0;
  /** Задержание/столкновение. */
  private arrestSelected = 0;
  private arrestCooldown = 0;
  private bumpCooldown = 0;
  /** Толкнутый прохожий и окно, чтобы извиниться (игру не останавливает). */
  private bumpTarget: Civilian | null = null;
  private bumpTimer = 0;
  /** Розыск 3: таймер подкрепления полиции. */
  private policeReinforceTimer = 6;
  /** Достижения, открытые в этой сессии; новые показываются тостом. */
  private unlockedAchievements: string[] = [];
  private achievementToast = '';
  private achievementToastTimer = 0;
  /** Воспоминание, чья кат-сцена сейчас идёт (для бонуса при просмотре). */
  private currentMemoryId: string | null = null;
  /** Секретные зоны с уже выданной наградой (docs/16 §5.5). */
  private rewardedZones = new Set<string>();
  /** Поднимаемые метательные предметы на земле (docs/16 §6.3). */
  private throwables: { id: string; x: number; y: number; kind: 'cone' | 'bin' | 'crate' }[] = [];
  /** Предмет в руках (бросок — HEAVY). */
  private heldItem: 'cone' | 'bin' | 'crate' | null = null;
  /** Акт IV: машины на проезжей части (docs/16 §5.3). */
  private roadCars: { x: number; y: number; vx: number; dir: 1 | -1; kind: 'car' | 'truck' | 'bus'; color: string }[] = [];
  /** Автозаки: приезжают и высаживают ОМОН (Розыск 3). */
  private paddyWagons: { x: number; y: number; dropped: boolean }[] = [];
  private carTimer = 1;
  /** Вспышка активации «Ярости», сек (docs/16 §7.3). */
  private rageFlash = 0;
  private prevRage = false;
  private particles: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];
  /** Всплывающие «+N ₽» над дропом. */
  private moneyPopups: { x: number; y: number; text: string; life: number; color: string }[] = [];
  /** Всплывающие реплики прохожих («СМОТРИ, КУДА ИДЁШЬ!»). */
  private speechBubbles: { x: number; y: number; text: string; life: number }[] = [];
  private mandarins: { x: number; y: number; taken: boolean }[] = [];
  private fade = 1;
  private actCardTimer = 0;
  private time = 0;
  private shake = 0;
  private menuBg: HTMLImageElement | null = null;

  // атмосфера
  private snow: { x: number; y: number; vy: number; wind: number }[] = [];

  constructor() {
    const canvas = document.getElementById('game') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('canvas #game не найден');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D недоступен');
    this.ctx = context;
    // физический буфер 2× (640×360), логика остаётся 320×180
    canvas.width = BUFFER_W;
    canvas.height = BUFFER_H;
    this.ctx.imageSmoothingEnabled = false;
    this.combat = new CombatSystem((ev) => this.onCombatEvent(ev));
    // фон главного меню (public/assets/ui/menu_bg.png)
    const menuImg = new Image();
    menuImg.onload = () => {
      this.menuBg = menuImg;
    };
    menuImg.src = `${import.meta.env.BASE_URL}assets/ui/menu_bg.png`;
    // PNG-атласы персонажей (public/assets/sprites/*.png); нет файлов — остаётся Rig.
    preloadCharacterSheets();
    preloadBackdrop('act1_skyline');
    for (let i = 0; i < 70; i++) {
      this.snow.push({ x: Math.random() * VIEW_W, y: Math.random() * VIEW_H, vy: 8 + Math.random() * 18, wind: 2 + Math.random() * 6 });
    }
    this.unlockedAchievements = evaluateAchievements(this.save);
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
    const { cssW, cssH } = displaySize(window.innerWidth, window.innerHeight);
    const canvas = this.ctx.canvas;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }

  private newGame(): void {
    this.save = createDefaultSaveState();
    this.saves.clear();
    this.loadAct(0);
    this.mode = 'play';
  }

  private continueGame(): void {
    const loaded = this.saves.load();
    if (!loaded) {
      this.newGame();
      return;
    }
    this.save = loaded;
    const startX = loaded.checkpoint.act === loaded.currentAct ? loaded.checkpoint.x : 0;
    this.loadAct(loaded.currentAct, startX);
    this.mode = 'play';
  }

  private loadAct(n: number, startX = 0): void {
    const act = ACTS[n];
    this.camera = new Camera(act.length);
    this.courier = new Courier({ id: 'courier', x: startX + 8, y: 145, hp: 100, hunger: this.save.hunger });
    this.courier.stamina = this.save.stamina;
    this.enemies = [];
    this.civilians = [];
    this.bumpTarget = null;
    this.bumpTimer = 0;
    this.bumpCooldown = 0;
    this.speechBubbles = [];
    this.boss = null;
    this.timur = null;
    this.stolenBy.clear();
    this.firedWaves.clear();
    this.openedDialogs.clear();
    this.rewardedZones.clear();
    this.throwables = [];
    this.heldItem = null;
    this.roadCars = [];
    this.paddyWagons = [];
    this.carTimer = 1;
    this.finaleOpened = false;
    this.deliveriesDone = 0;
    this.orderDeadline = DELIVERY_TIME;
    this.drunkAfterOpened = false;
    this.drunkKnockedOut = false;
    this.drunkFled = false;
    this.collectorAfterOpened = false;
    this.actWavesJustSpawned = 0;
    this.deferredDialogs.clear();
    // возрождение с чекпоинта: ранние волны не переспавниваем (docs/16 §7.1)
    for (let i = 0; i < act.waves.length; i++) {
      if (act.waves[i].triggerX < startX - 50) this.firedWaves.add(i);
    }
    // прохожие: 8 на акт — 2 болтающие пары, 2 собачника, 2 обычных, распределены по уровню
    const span = Math.max(1200, act.length - 400);
    const civDefs: Array<{ x: number; y: number; dir: 1 | -1; role: CivilianKind }> = [];
    for (let p = 0; p < 2; p++) {
      const cx = 420 + p * Math.floor(span / 2) + Math.floor(Math.random() * 160);
      const cy = 122 + (p % 2) * 8;
      civDefs.push({ x: cx, y: cy, dir: 1, role: 'chat' });
      civDefs.push({ x: cx + 13, y: cy, dir: -1, role: 'chat' });
    }
    for (let d = 0; d < 2; d++) {
      const cx = 300 + d * Math.floor(span / 2) + 160;
      civDefs.push({ x: cx, y: 128 + (d % 2) * 6, dir: d % 2 === 0 ? 1 : -1, role: 'dog' });
    }
    for (let w = 0; w < 2; w++) {
      const cx = 520 + w * Math.floor(span / 2) + 80;
      civDefs.push({ x: cx, y: 116 + (w % 2) * 12, dir: w % 2 === 0 ? 1 : -1, role: 'walker' });
    }
    for (let i = 0; i < civDefs.length; i++) {
      const d = civDefs[i];
      this.civilians.push(new Civilian(`c${i}`, d.x, d.y, d.dir, d.role));
    }
    // мандарины по улице (дроп еды), разбросаны по длине и глубине
    this.mandarins = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      this.mandarins.push({ x: 200 + (i * act.length) / count, y: 126 + (i % 3) * 14, taken: false });
    }
    this.objects = OBJECTS.objects.filter((o) => o.act === n).map((o) => ({ ...o, broken: false }));
    this.fade = 1;
    this.actCardTimer = 2.0;
    this.dodgeTimer = 0;
    this.dodgeCooldown = 0;
    this.hurtTimer = 0;
    this.lastStepFrame = -1;
    this.lastHeat = this.save.policeHeat;
    this.cameraLockX = null;
    this.camera.follow(startX + 8);
    this.save = {
      ...this.save,
      hp: 100,
      currentAct: n,
      // в метро и пентхаусе транспорта нет (docs/16 §6.1)
      vehicle: n === 2 || n === 6 ? null : this.save.vehicle,
      checkpoint: { act: n, x: startX, timeMinutes: this.save.timeMinutes },
    };
    // добрая карма: дежурный даёт бесплатный чай раз за акт (docs/16 §7.2)
    const teaFlag = `tea_${n}`;
    if (this.save.karma >= 20 && this.save.policeHeat === 0 && !this.save.flags[teaFlag]) {
      this.save = {
        ...this.save,
        inventory: this.save.inventory.includes('HOT_TEA')
          ? this.save.inventory
          : [...this.save.inventory, 'HOT_TEA'],
        flags: { ...this.save.flags, [teaFlag]: true },
      };
    }
    this.timer.start(this.save.timeMinutes);
    this.saves.save(this.save);
    this.syncAchievements();
    // музыка акта (зацикленно); если трека нет — тишина
    this.audio.stopMusic();
    const track = ACT_MUSIC_FILE[n];
    if (track) this.audio.playMusic(`${import.meta.env.BASE_URL}assets/audio/music/${track}`);
    const mem = this.memory.tryTrigger(this.save, n, { type: 'auto' });
    if (mem) this.openMemory(mem.id);
  }

  /** Открыть подэкран из меню/паузы (ESC возвращает обратно). */
  private openSub(mode: Mode): void {
    this.returnMode = this.mode;
    this.mode = mode;
    this.subSelected = 0;
    this.audio.playSfx('ui');
  }

  /** Доступность акта в «Выборе акта». */
  private isActUnlocked(n: number): boolean {
    if (n === 0 || this.save.completed || this.save.currentAct >= n) return true;
    const flag = ACT_CLEAR_FLAGS[n];
    return flag ? this.save.flags[flag] === true : false;
  }

  /** Цели текущего акта для журнала заданий. */
  private objectives(): string[] {
    if (this.save.currentAct === 0) {
      const t = Math.max(0, Math.ceil(this.orderDeadline));
      const late = this.orderDeadline <= 0;
      const mm = Math.floor(t / 60);
      const ss = String(t % 60).padStart(2, '0');
      return [
        `Доставь 3 заказа: ${this.deliveriesDone}/3`,
        `Доставка: ${mm}:${ss}${late ? ' — опоздание!' : ''}`,
      ];
    }
    return [ACT_OBJECTIVE[this.save.currentAct] ?? `Акт ${this.save.currentAct}`];
  }

  /** Проверить новые достижения и показать тост. */
  private syncAchievements(): void {
    const now = evaluateAchievements(this.save);
    const fresh = now.find((id) => !this.unlockedAchievements.includes(id));
    if (fresh) {
      const a = ACHIEVEMENTS_CACHE.find((x) => x.id === fresh);
      this.achievementToast = a ? `ДОСТИЖЕНИЕ: ${a.title}` : 'ДОСТИЖЕНИЕ';
      this.achievementToastTimer = 3;
      this.audio.playSfx('cash');
    }
    this.unlockedAchievements = now;
  }

  private openMemory(id: string): void {
    const scene = this.memory.get(id);
    if (!scene) return;
    this.cutscene = new CutscenePlayer(scene.lines);
    this.currentMemoryId = id;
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
    this.dialogLineTime = 0;
    this.playLineSfx();
  }

  /** Проиграть sfx текущей реплики (если задан). */
  private playLineSfx(): void {
    const line = this.dialog?.lines[this.dialog.lineIndex];
    if (line?.sfx) this.audio.playSfx(line.sfx);
  }

  private advanceDialog(): void {
    if (!this.dialog) return;
    const node = this.dialogs.getNode(this.dialog.nodeId)!;
    if (this.dialog.lineIndex < this.dialog.lines.length - 1) {
      this.dialog.lineIndex++;
      this.dialogLineTime = 0;
      this.playLineSfx();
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
    this.syncAchievements();
    if (res.next) this.openDialog(res.next);
    else this.mode = 'play';
  }

  private closeDialog(onEnd: string | null | undefined): void {
    if (!this.dialog) return;
    const node = this.dialogs.getNode(this.dialog.nodeId);
    if (node?.sfx) for (const s of node.sfx) this.audio.playSfx(s);
    this.save = this.dialogs.complete(this.save, this.dialog.nodeId);
    this.dialog = null;
    this.mode = 'play';
    this.syncAchievements();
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
    } else if (hook === 'lottery_draw') {
      // лотерея: крошечный шанс выиграть долг брата (docs/02 §5.4)
      if (Math.random() < 0.005) {
        this.save = { ...this.save, money: this.save.money + 5_000_000, flags: { ...this.save.flags, lottery_won: true } };
        this.audio.playSfx('cash');
        this.openDialog('dlg_lottery_win');
      } else {
        this.openDialog('dlg_lottery_lose');
      }
    } else if (hook.startsWith('combat_wave(')) {
      this.spawnCombatWave(hook.match(/"([^"]+)"/)?.[1] ?? '');
    } else if (hook === 'spawn_police_patrol') {
      this.enemies.push(new Enemy(`patrol_${Math.floor(this.time * 60)}`, 'PPS', this.courier.state.x + 140, this.courier.state.y));
    } else if (hook === 'boss_phase_suv') {
      // Акт IV, фаза 2: командир садится в внедорожник (docs/16 §4.4)
      this.boss = new Boss('suv_phase', 'BOSS_COMMANDER', this.courier.state.x + 200, this.courier.state.y);
      this.audio.playSfx('engine_roar');
      this.setBossCheckpoint();
      if (this.cameraLockX === null) this.cameraLockX = this.camera.x;
    } else if (hook.startsWith('tutorial(')) {
      this.showTutorial(hook.match(/"([^"]+)"/)?.[1] ?? '');
    } else if (hook === 'ending_branch') {
      const ending = resolveEnding(this.save);
      this.save = { ...this.save, ending, completed: true };
      const node = ending === 'light' ? 'dlg_ending_light' : ending === 'dark' ? 'dlg_ending_dark' : 'dlg_ending_neutral';
      this.openDialog(node);
    } else if (hook === 'ending_screen') {
      this.mode = 'ending';
      // финальный трек «00:00» — зацикленно (docs/03 §6.5)
      this.audio.playMusic(`${import.meta.env.BASE_URL}assets/audio/music/bgm_00.ogg`);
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
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    if (this.rageFlash > 0) this.rageFlash = Math.max(0, this.rageFlash - dt);
    if (this.tutorialTimer > 0) this.tutorialTimer = Math.max(0, this.tutorialTimer - dt);
    if (this.arrestCooldown > 0) this.arrestCooldown = Math.max(0, this.arrestCooldown - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    if (this.achievementToastTimer > 0) this.achievementToastTimer = Math.max(0, this.achievementToastTimer - dt);

    if (this.mode === 'title') {
      if (this.titleScreen === 'main') {
        if (this.input.wasPressed('UP')) this.titleSelected = Math.max(0, this.titleSelected - 1);
        if (this.input.wasPressed('DOWN')) this.titleSelected = Math.min(TITLE_ITEMS.length - 1, this.titleSelected + 1);
        if (this.input.wasPressed('CONFIRM') || this.input.wasPressed('ATTACK')) {
          this.audio.unlock();
          this.music.unlock();
          this.audio.playSfx('ui');
          if (this.titleSelected === 0) this.newGame();
          else if (this.titleSelected === 1) this.continueGame();
          else if (this.titleSelected === 2) this.openSub('actselect');
          else if (this.titleSelected === 3) this.openSub('achievements');
          else if (this.titleSelected === 4) this.openSub('gallery');
          else {
            this.titleScreen = 'settings';
            this.settingsSelected = 0;
          }
        }
      } else if (this.titleScreen === 'controls') {
        // экран управления: листание списка, ESC — назад в настройки
        if (this.input.wasPressed('UP')) this.settingsSelected = Math.max(0, this.settingsSelected - 1);
        if (this.input.wasPressed('DOWN')) this.settingsSelected = Math.min(CONTROLS_ROWS.length - 1, this.settingsSelected + 1);
        if (this.input.wasPressed('CANCEL') || this.input.wasPressed('CONFIRM')) {
          this.titleScreen = 'settings';
          this.settingsSelected = 3;
        }
      } else {
        // настройки
        if (this.input.wasPressed('UP')) this.settingsSelected = Math.max(0, this.settingsSelected - 1);
        if (this.input.wasPressed('DOWN')) this.settingsSelected = Math.min(4, this.settingsSelected + 1);
        if (this.input.wasPressed('LEFT') || this.input.wasPressed('RIGHT')) {
          const dir = this.input.wasPressed('RIGHT') ? 1 : -1;
          if (this.settingsSelected === 0) {
            this.settings = { ...this.settings, volume: Math.max(0, Math.min(100, this.settings.volume + dir * 10)) };
            this.audio.setMuted(this.settings.volume === 0);
          } else if (this.settingsSelected === 1) {
            this.settings = { ...this.settings, screenShake: !this.settings.screenShake };
          } else if (this.settingsSelected === 2) {
            this.settings = { ...this.settings, flashes: !this.settings.flashes };
          }
        }
        if (this.input.wasPressed('CONFIRM') && this.settingsSelected === 3) {
          this.titleScreen = 'controls';
          this.settingsSelected = 0;
        } else if (this.input.wasPressed('CANCEL') || (this.input.wasPressed('CONFIRM') && this.settingsSelected === 4)) {
          if (this.settingsReturn === 'pause') {
            this.mode = 'pause';
            this.settingsReturn = 'title';
          } else {
            this.titleScreen = 'main';
            this.titleSelected = 5;
          }
        }
      }
    } else if (this.mode === 'play') {
      if (this.input.wasPressed('PAUSE')) {
        this.mode = 'pause';
        this.pauseSelected = 0;
      } else if (this.actCardTimer <= 0) {
        this.updatePlay(dt);
      }
    } else if (this.mode === 'pause') {
      if (this.input.wasPressed('UP')) this.pauseSelected = Math.max(0, this.pauseSelected - 1);
      if (this.input.wasPressed('DOWN')) this.pauseSelected = Math.min(4, this.pauseSelected + 1);
      if (this.input.wasPressed('PAUSE') || this.input.wasPressed('CANCEL')) {
        this.mode = 'play';
      } else if (this.input.wasPressed('CONFIRM')) {
        if (this.pauseSelected === 0) this.mode = 'play';
        else if (this.pauseSelected === 1) this.openSub('gallery');
        else if (this.pauseSelected === 2) this.openSub('phone');
        else if (this.pauseSelected === 3) {
          this.titleScreen = 'settings';
          this.settingsReturn = 'pause';
          this.settingsSelected = 0;
          this.mode = 'title';
        } else {
          this.audio.stopMusic();
          this.mode = 'title';
          this.titleScreen = 'main';
          this.titleSelected = 0;
        }
      }
    } else if (this.mode === 'dialog') {
      this.updateDialog(dt);
    } else if (this.mode === 'cutscene') {
      // ENTER/E/Z — листать; ESC — пропустить AND пометить как просмотренное
      const advanceLine =
        this.input.wasPressed('CONFIRM') || this.input.wasPressed('INTERACT') || this.input.wasPressed('ATTACK');
      const cancel = this.input.wasPressed('CANCEL');
      if (advanceLine || cancel) {
        if (!this.cutscene) {
          this.currentMemoryId = null;
          this.mode = 'play';
        } else if (cancel) {
          // ESC пропускает сцену — но бонус/отметка всё равно применяются
          if (this.currentMemoryId) {
            this.save = this.memory.view(this.save, this.currentMemoryId);
            this.currentMemoryId = null;
            this.syncAchievements();
          }
          this.cutscene = null;
          this.mode = 'play';
        } else if (this.cutscene.advance() === null) {
          // последняя реплика листается → закрываем сразу, без пустого кадра
          if (this.currentMemoryId) {
            this.save = this.memory.view(this.save, this.currentMemoryId);
            this.currentMemoryId = null;
            this.syncAchievements();
          }
          this.cutscene = null;
          this.mode = 'play';
        }
      }
    } else if (this.mode === 'death') {
      this.deathTimer += dt;
      if (this.deathTimer > 0.3 && this.input.wasPressed('CONFIRM')) {
        this.save = { ...this.save, timeMinutes: this.save.checkpoint.timeMinutes };
        this.loadAct(this.save.currentAct, this.save.checkpoint.x);
        this.mode = 'play';
      }
    } else if (this.mode === 'gameover') {
      if (this.input.wasPressed('CONFIRM')) {
        this.save = { ...this.save, timeMinutes: this.save.checkpoint.timeMinutes };
        this.loadAct(this.save.currentAct, this.save.checkpoint.x);
        this.mode = 'play';
      }
    } else if (this.mode === 'ending') {
      if (this.input.wasPressed('CONFIRM')) {
        this.audio.stopMusic();
        this.mode = 'title';
        this.titleSelected = 0;
      }
    } else if (this.mode === 'actselect') {
      if (this.input.wasPressed('UP')) this.subSelected = Math.max(0, this.subSelected - 1);
      if (this.input.wasPressed('DOWN')) this.subSelected = Math.min(6, this.subSelected + 1);
      if (this.input.wasPressed('CONFIRM') && this.isActUnlocked(this.subSelected)) {
        const n = this.subSelected;
        this.save = { ...this.save, currentAct: n, timeMinutes: n === 0 ? 1345 : this.save.timeMinutes };
        this.loadAct(n);
        this.mode = 'play';
        this.audio.playSfx('ui');
      } else if (this.input.wasPressed('CANCEL')) {
        this.mode = 'title';
        this.titleSelected = 2;
      }
    } else if (this.mode === 'achievements') {
      if (this.input.wasPressed('UP')) this.subSelected = Math.max(0, this.subSelected - 1);
      if (this.input.wasPressed('DOWN')) this.subSelected = Math.min(ACHIEVEMENTS_CACHE.length - 1, this.subSelected + 1);
      if (this.input.wasPressed('CANCEL') || this.input.wasPressed('CONFIRM')) this.mode = this.returnMode;
    } else if (this.mode === 'gallery') {
      const n = this.memory.all().length;
      if (this.input.wasPressed('UP')) this.subSelected = Math.max(0, this.subSelected - 1);
      if (this.input.wasPressed('DOWN')) this.subSelected = Math.min(n - 1, this.subSelected + 1);
      if (this.input.wasPressed('CANCEL') || this.input.wasPressed('CONFIRM')) this.mode = this.returnMode;
    } else if (this.mode === 'phone') {
      if (this.input.wasPressed('CANCEL') || this.input.wasPressed('CONFIRM')) this.mode = this.returnMode;
    } else if (this.mode === 'arrest') {
      const opts = arrestOptions(this.save);
      if (this.input.wasPressed('UP') || this.input.wasPressed('DOWN')) {
        const dir = this.input.wasPressed('DOWN') ? 1 : -1;
        for (let k = 1; k <= opts.length; k++) {
          const next = (this.arrestSelected + dir * k + opts.length) % opts.length;
          if (opts[next].available) {
            this.arrestSelected = next;
            break;
          }
        }
      }
      if (this.input.wasPressed('CONFIRM') && opts[this.arrestSelected]?.available) {
        const res = resolveArrest(this.save, opts[this.arrestSelected].id as ArrestChoice);
        this.save = res.save;
        this.audio.playSfx(res.sfx);
        this.arrestCooldown = 12;
        if (res.arrested) {
          // арест: забирают в автозак, деньги сгорают, уровень с начала
          this.save = { ...this.save, money: 0, policeHeat: 0 };
          this.loadAct(this.save.currentAct);
          this.mode = 'play';
        } else {
          for (let i = 0; i < res.spawnPolice; i++) {
            this.enemies.push(new Enemy(`arrest_${i}`, 'PPS', this.courier.state.x + 80 + i * 24, this.courier.state.y));
          }
          this.mode = 'play';
        }
      } else if (this.input.wasPressed('CANCEL')) {
        this.arrestCooldown = 12;
        this.mode = 'play';
      }
    }

    this.input.endFrame();
  }

  private updateDialog(dt: number): void {
    if (!this.dialog) return;
    const showingChoices = this.dialog.lineIndex >= this.dialog.lines.length;
    this.dialogLineTime += dt;

    // typewriter: первый CONFIRM допечатывает строку, второй — листает дальше
    const line = showingChoices ? null : this.dialog.lines[this.dialog.lineIndex];
    const done = !line || this.dialogLineTime * DIALOG_CPS >= line.text.length;

    const advance = this.input.wasPressed('CONFIRM') || this.input.wasPressed('INTERACT') || this.input.wasPressed('ATTACK');
    if (advance) {
      if (showingChoices && this.dialog.choices.length > 0) this.chooseDialog();
      else if (line && !done) this.dialogLineTime = line.text.length / DIALOG_CPS; // допечатать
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

  /** Начать приём: фиксируем замах и блокируем повторный ввод до конца приёма. */
  private startAttack(move: AttackType): void {
    const spec = MOVES[move];
    this.pendingMove = move;
    this.attackWindup = spec.windup;
    this.attackLock = Math.max(spec.frames, 6);
    this.attackElapsed = 0;
  }

  /** Замах кончился — наносим урон, даём отклик и фиксируем восстановление. */
  private landPendingAttack(): void {
    const move = this.pendingMove;
    this.pendingMove = null;
    if (!move) return;
    const hits = this.combat.resolve(this.courier, this.targets(), move);

    if (move === 'boxSwing') {
      this.audio.playSfx('box');
      this.shake = 6;
      this.hitstop = 4;
      // белые искры размаха (docs/16 §1.5)
      this.spawnHit(this.courier.state.x + this.courier.state.facing * 20, this.courier.state.y - 12, '#ffffff', 12);
      // короб задевает прохожих — те дерутся или убегают, а не падают сразу
      for (const c of this.civilians) {
        if (c.alive && !c.hostile && Math.abs(c.state.x - this.courier.state.x) < 40 && Math.abs(c.state.y - this.courier.state.y) <= 12) {
          this.assaultCivilian(c);
        }
      }
    } else if (hits.some((h) => h.damage > 0)) {
      const heavy = move === 'lowKick' || move === 'jumpKick' || move === 'throwItem';
      this.audio.playSfx(heavy ? 'hit_heavy' : 'hit');
    }

    for (const h of hits) this.applyHitFeedback(h);
    this.breakObjects();
  }

  /** Бросок предмета из рук: 15 урона + knockdown в радиусе 60 px (docs/16 §6.3). */
  private throwHeldItem(): void {
    if (!this.heldItem) return;
    this.heldItem = null;
    this.audio.playSfx('throw_whoosh');
    this.attackLock = 8;
    this.attackElapsed = 0;
    this.spawnHit(this.courier.state.x + this.courier.state.facing * 30, this.courier.state.y - 14, '#8a7a4a', 6);
    const hits = this.combat.resolve(this.courier, this.targets(), 'throwItem');
    for (const h of hits) this.applyHitFeedback(h);
    if (hits.some((h) => h.damage > 0)) this.audio.playSfx('hit_heavy');
  }

  /** Поза курьера для рендера: замах/удар/прыжок/уклон/боль/смерть (docs/16 §2.1). */
  private attackPose(): CourierPose {
    if (!this.courier.alive) return 'dead';
    if (this.dodgeTimer > 0) return 'dodge';
    if (this.hurtTimer > 0) return 'hurt';
    if (this.courier.state.z > 0) return this.pendingMove === 'jumpKick' || this.attackLock > 0 ? 'jumpkick' : 'jump';
    if (this.pendingMove === 'boxSwing') return 'swing';
    if (this.pendingMove === 'jab') return 'jab';
    if (this.pendingMove === 'straight') return 'straight';
    if (this.pendingMove === 'lowKick') return 'lowkick';
    const moving =
      this.input.isDown('LEFT') || this.input.isDown('RIGHT') || this.input.isDown('UP') || this.input.isDown('DOWN');
    if (!moving) return 'idle';
    return this.courier.isSprinting() ? 'run' : 'walk';
  }

  /**
   * Звук шага строго в кадр постановки стопы (`col` 1 и 3) 4-кадрового цикла walk/run.
   * Кадр считается той же формулой, что в рендере: `computeAnimFrame(anim, time * 6)`.
   */
  private syncFootsteps(): void {
    const pose = this.attackPose();
    const movePose: FootstepPose | null = pose === 'walk' || pose === 'run' ? pose : null;
    const col =
      movePose === null ? 0 : computeAnimFrame(COURIER_SHEET.anims[movePose], this.time * 6);
    const grounded = this.courier.state.z <= 0 && this.dodgeTimer <= 0;
    if (!grounded) this.lastStepFrame = -1;
    const res = resolveFootstep({ pose: movePose, col, grounded, lastStepFrame: this.lastStepFrame });
    this.lastStepFrame = res.lastStepFrame;
    if (!res.step || movePose === null) return;
    this.audio.playSfx(stepSfx(movePose));
    // взбитый снег из-под стопы (docs/16 §1.5)
    this.spawnHit(this.courier.state.x, this.courier.state.y, '#dfe6e9', 2);
  }

  private updatePlay(dt: number): void {
    // хитстоп замораживает мир на N кадров
    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }
    // диалог после КО босса — только когда закончился freeze-frame
    if (this.bossAfterDialog) {
      const d = this.bossAfterDialog;
      this.bossAfterDialog = null;
      this.openDialog(d);
      return;
    }

    const act = ACTS[this.save.currentAct];
    // журнал заданий (Tab)
    if (this.input.wasPressed('QUESTS')) this.questsOpen = !this.questsOpen;
    // Проезжая часть (уличные акты): ниже ROAD_Y — быстрее, но под колёса (docs/16 §5.3)
    const onRoad = isStreetAct(this.save.currentAct) && this.courier.state.y >= ROAD_Y;
    this.courier.vehicleMult = this.save.vehicle ? VEHICLE_SPEED[this.save.vehicle] : onRoad ? 1.25 : 1;
    this.courier.sprinting = this.input.isDown('SPRINT');
    if (this.dodgeCooldown > 0) this.dodgeCooldown--;
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);

    // Уклонение (docs/16 §2.4): C/RB, 18 кадров, i-frames 12,
    // отмена приёма в первые 8 кадров, сдвиг 24 px.
    const wantsDodge = this.input.wasPressed('DODGE');
    const canCancel =
      this.pendingMove !== null || this.attackLock > 0 ? canDodgeCancel(this.attackElapsed) : true;
    if (wantsDodge && this.dodgeTimer <= 0 && this.dodgeCooldown <= 0 && this.courier.state.z <= 0 && canCancel) {
      if (this.pendingMove || this.attackLock > 0) {
        this.pendingMove = null;
        this.attackLock = 0;
        this.attackWindup = 0;
      }
      const dir = this.input.isDown('LEFT') ? -1 : this.input.isDown('RIGHT') ? 1 : this.courier.state.facing;
      this.dodgeDir = dir as 1 | -1;
      this.dodgeTimer = 18 / 60;
      this.dodgeCooldown = 24 / 60;
      this.combat.setInvulnerable('courier', 12);
      this.audio.playSfx('step');
    }

    // прыжок (ось Z)
    if (this.input.wasPressed('JUMP') && this.courier.state.z <= 0 && this.dodgeTimer <= 0) {
      if (this.save.vehicle) this.save = { ...this.save, vehicle: null }; // слезает
      this.courier.state.vz = 160;
      this.audio.playSfx('jump');
    }
    this.courier.state.vz -= 450 * dt;

    if (this.dodgeTimer > 0) {
      // рывок уклонения: 24 px за 18 кадров
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.courier.state.vx = this.dodgeDir * (24 / (18 / 60));
      this.courier.state.vy = 0;
      this.courier.state.facing = this.dodgeDir;
      this.courier.update(dt);
    } else {
      this.courier.move(
        {
          left: this.input.isDown('LEFT'),
          right: this.input.isDown('RIGHT'),
          up: this.input.isDown('UP'),
          down: this.input.isDown('DOWN'),
        },
        dt,
      );
      // шаги: SFX строго в кадр постановки стопы (1/3) цикла walk/run (docs/16 §8.1)
      this.syncFootsteps();
    }
    const maxX =
      this.cameraLockX !== null ? Math.min(act.length - 8, this.cameraLockX + VIEW_W - 8) : act.length - 8;
    this.courier.state.x = Math.max(0, Math.min(maxX, this.courier.state.x));
    this.courier.state.y = Math.max(act.walkBoundsY[0], Math.min(act.walkBoundsY[1], this.courier.state.y));
    // припаркованные машины — препятствия: в парковочном ряду не проходим сквозь кузов
    if (
      isStreetAct(this.save.currentAct) &&
      this.courier.state.z <= 0 &&
      this.courier.state.y >= PARK_Y &&
      this.courier.state.y < ROAD_Y &&
      parkedCarAt(this.save.currentAct, this.courier.state.x)
    ) {
      this.courier.state.y = PARK_Y - 1;
    }
    if (this.courier.state.z <= 0) {
      this.courier.state.z = 0;
      this.courier.state.vz = 0;
    }
    this.camera.follow(this.courier.state.x);
    if (this.cameraLockX !== null) this.camera.x = this.cameraLockX;

    // Машины на проезжей части: двусторонний амбиентный трафик; сбивают, только если на дороге
    if (isStreetAct(this.save.currentAct)) {
      this.carTimer -= dt;
      if (this.carTimer <= 0) {
        const kind = Math.random() < 0.6 ? 'car' : Math.random() < 0.5 ? 'truck' : 'bus';
        const len = kind === 'car' ? 40 : kind === 'truck' ? 56 : 64;
        const dir: 1 | -1 = Math.random() < 0.7 ? -1 : 1; // в основном влево, изредка навстречу
        const colors = ['#2a3a4a', '#3a2a2a', '#4a5a3a', '#3a3a4a'];
        this.roadCars.push({
          x: dir === -1 ? this.camera.x + VIEW_W + len : this.camera.x - len,
          y: ROAD_Y + 10 + (Math.random() < 0.5 ? 0 : 5),
          vx: dir * (120 + Math.random() * 30),
          dir,
          kind,
          color: colors[Math.floor(Math.random() * colors.length)],
        });
        this.carTimer = 3 + Math.random() * 2;
      }
      for (const car of this.roadCars) car.x += car.vx * dt;
      this.roadCars = this.roadCars.filter((c) => c.x > this.camera.x - 120 && c.x < this.camera.x + VIEW_W + 120);

      // автозаки: едут вправо, у курьера высаживают ОМОН
      for (const w of this.paddyWagons) {
        w.x += 140 * dt;
        if (!w.dropped && w.x >= this.courier.state.x - 60) {
          w.dropped = true;
          for (let k = 0; k < 2; k++) {
            this.enemies.push(new Enemy(`omon_${Math.floor(this.time * 60)}_${k}`, 'PPS', w.x + 10 + k * 30, this.courier.state.y));
          }
          this.spawnHit(w.x, w.y - 16, '#ff4757', 4);
        }
      }
      this.paddyWagons = this.paddyWagons.filter((w) => w.x < this.camera.x + VIEW_W + 100);

      if (onRoad && !this.combat.isInvulnerable('courier') && this.courier.state.z <= 12) {
        const hitCar = this.roadCars.find(
          (c) =>
            Math.abs(c.x - this.courier.state.x) < (c.kind === 'car' ? 22 : c.kind === 'truck' ? 30 : 34) &&
            Math.abs(c.y - this.courier.state.y) < 12,
        );
        if (hitCar) {
          this.damagePlayer(20);
          this.courier.state.x = Math.max(0, this.courier.state.x - 24);
          this.roadCars = this.roadCars.filter((c) => c !== hitCar);
        }
      }
    }

    if (this.comboWindow > 0) this.comboWindow--;

    // атака: замах → попадание → восстановление (docs/07 §3/§13)
    if (this.attackLock > 0) {
      this.attackLock--;
      this.attackElapsed++;
    }
    if (this.pendingMove && this.attackWindup > 0) {
      this.attackWindup--;
      if (this.attackWindup === 0) this.landPendingAttack();
    }
    if (this.attackLock <= 0 && !this.pendingMove && this.dodgeTimer <= 0) {
      if (this.input.wasPressed('ATTACK')) {
        if (this.save.vehicle) this.save = { ...this.save, vehicle: null }; // верхом не драться
        this.startAttack(this.courier.state.z > 0 ? 'jumpKick' : this.nextComboMove());
      } else if (this.input.wasPressed('HEAVY')) {
        if (this.save.vehicle) this.save = { ...this.save, vehicle: null };
        if (this.heldItem) this.throwHeldItem();
        else this.startAttack('boxSwing');
      }
    }

    if (this.actWavesJustSpawned < 100000) this.actWavesJustSpawned++;
    this.spawnWaves(act);

    for (const e of this.enemies) {
      // карманник: при контакте срезает часть денег (один раз)
      if (e.type === 'PICKPOCKET' && e.alive && !e.defeated && !this.stolenBy.has(e.id) && Math.abs(e.state.x - this.courier.state.x) < 16) {
        this.stolenBy.add(e.id);
        const amount = Math.floor(this.save.money * 0.2);
        this.save = { ...this.save, money: Math.max(0, this.save.money - amount) };
        this.spawnHit(e.state.x, e.state.y - 10, '#ffd166');
      }
      e.updateAI(dt, this.courier.state.x, this.courier.state.y, false, this.courier.state.facing);
      const dmg = e.attackDamage();
      if (dmg > 0) this.damagePlayer(dmg);
    }
    if (this.boss) {
      this.boss.updateAI(dt, this.courier.state.x, this.courier.state.y, true);
      const dmg = this.boss.attackDamage();
      if (dmg > 0) {
        // осколки витрины: зона + стеклянный звук (docs/16 §4.6)
        if (this.boss.glassAOE) {
          this.spawnHit(this.boss.state.x + this.boss.state.facing * 20, this.boss.state.y - 14, '#9fd8e8', 10);
          this.audio.playSfx('glass_break');
        }
        this.damagePlayer(dmg);
      }
    }
    this.combat.tick();

    // вызов подмоги боссом (docs/07 §5)
    if (this.boss && this.boss.shouldSummon()) {
      const s = this.boss.spec.summon!;
      this.boss.markSummoned();
      for (let i = 0; i < s.count; i++) {
        this.enemies.push(new Enemy(`summon_${i}`, s.type, this.boss.state.x + (i % 2 === 0 ? 50 : -50), this.boss.state.y));
      }
    }
    // Бергман: сцена второй фазы (снял пиджак) на 50% HP
    if (this.boss && this.boss.spec.type === 'BOSS_BERGMAN' && this.boss.phase === 2 && !this.save.flags['act6_phase2']) {
      this.openDialog('dlg_act6_phase2');
      return;
    }
    // лимит врагов на экране (docs/07 §13: ≤ 6)
    if (this.enemies.length > 6) this.enemies = this.enemies.slice(0, 6);

    // побеждённые — деньги один раз; поверженные тела НЕ покидают улицу
    for (const e of this.enemies) {
      if (!e.paidOut) {
        if (e.wasBeaten) {
          e.paidOut = true; // добит на снегу — дроп уже выдан в момент удара
        } else if (!e.alive && !e.defeated) {
          const drop = e.defeat();
          if (drop > 0) {
            this.save = { ...this.save, money: this.save.money + drop };
            this.spawnHit(e.state.x, e.state.y - 12, '#ffd166', 6);
            this.spawnMoneyPopup(e.state.x, e.state.y - 18, drop);
          }
        }
      }
      // пьяница в панике: первый нокдаун не убивает, а пускает в бегство
      if (e.type === 'DRUNK' && !e.drunkScareDone && !e.defeated && e.alive && (e.state.hp <= 0 || e.knockedDown || e.falling)) {
        e.drunkScareDone = true;
        e.knockedDown = false;
        e.falling = false;
        e.state.hp = Math.max(1, Math.ceil(e.state.maxHp * 0.3));
        e.flee(this.courier.state.x);
        // капитуляция: «Ладно, мир!» — реплика вместо тихого исчезновения
        this.openDialog('dlg_act0_drunk_after');
        this.speechBubbles.push({ x: e.state.x, y: e.state.y - 30, text: 'НЕ НАДО! Я УХОЖУ!', life: 2.2 });
      }
    }
    // деспавн: только сбежавший живой враг за границей экрана; тела остаются лежать на снегу
    this.enemies = this.enemies.filter((e) => {
      if (!e.fleeing || e.state.x <= this.camera.x + VIEW_W + 80) return true;
      e.escaped = true; // тихо ушёл за кадр — сюжетный гейт пьяницы считается закрытым
      if (e.type === 'DRUNK') this.drunkFled = true;
      return false;
    });
    // волна зачищена — отпускаем камеру (docs/16 §5.2)
    if (this.cameraLockX !== null && this.enemies.length === 0 && (!this.boss || !this.boss.alive)) {
      this.cameraLockX = null;
    }

    // Полиция преследует уже с 1 звезды; на 3 — ОМОН приезжает из автозака
    if (this.save.policeHeat >= 1 && this.mode === 'play') {
      this.policeReinforceTimer -= dt;
      if (this.policeReinforceTimer <= 0 && this.enemies.length < 6) {
        if (this.save.policeHeat === 3) {
          this.spawnPaddyWagon(); // автозак привозит ОМОН
        } else {
          this.enemies.push(
            new Enemy(`police_${Math.floor(this.time * 60)}`, 'PPS', this.spawnEdgeX(this.courier.state.x), this.courier.state.y),
          );
        }
        this.policeReinforceTimer = this.save.policeHeat === 3 ? 8 : 10;
        this.audio.playSfx('police_sirens');
      }
    }
    if (this.boss && !this.boss.alive) {
      const type = this.boss.spec.type;
      const id = this.boss.id;
      // freeze-frame на нокауте: 20 кадров + тряска 8 + красный вылет (docs/16 §1.6)
      this.hitstop = Math.max(this.hitstop, 20);
      this.shake = Math.max(this.shake, 8);
      this.spawnHit(this.boss.state.x, this.boss.state.y - 14, '#ff4757', 12);
      this.audio.playSfx('hit_heavy');
      if (type === 'BOSS_BERGMAN') this.audio.playSfx('fireworks');
      else if (type === 'BOSS_COMMANDER') this.audio.playSfx('car_stall');
      this.boss = null;
      const after = this.bossAfterDialogFor(type, id);
      if (after) this.bossAfterDialog = after;
    }

    const combatNear = this.enemies.some((e) => Math.abs(e.state.x - this.courier.state.x) < 80);
    const civMinY = act.walkBoundsY[0];
    const civMaxY = isStreetAct(this.save.currentAct) ? PARK_Y - 6 : act.walkBoundsY[1];
    for (const c of this.civilians) {
      // heat=3 — улицы пустеют; heat≥2 — прохожие разбегаются (docs/16 §7.2)
      if (this.save.policeHeat >= 3) {
        c.alive = false;
        continue;
      }
      // агрессивный прохожий после конфликта: преследует и бьёт
      if (c.hostile && c.alive) {
        if (c.updateHostile(dt, this.courier.state.x, this.courier.state.y)) this.damagePlayer(8, true);
        c.bounce(0, act.length - 16);
      } else if (this.bumpTarget === c && c.shoveTimer <= 0) {
        // толкнутый замер и смотрит на игрока — окно извинения
        c.aiState = 'idle';
        c.state.vx = 0;
        c.state.vy = 0;
        c.state.facing = this.courier.state.x >= c.state.x ? 1 : -1;
      } else {
        c.updateAI(dt, combatNear || this.save.policeHeat >= 2);
        c.bounce(0, act.length - 16);
      }
      // прохожие не заходят на проезжую часть — только тротуар
      c.state.y = Math.max(civMinY, Math.min(civMaxY, c.state.y));
    }

    // задержание: ППС догнал при розыске ≥1 (общая механика для всех актов)
    if (
      this.save.policeHeat >= 1 &&
      this.arrestCooldown <= 0 &&
      this.attackLock <= 0 &&
      !this.pendingMove &&
      this.mode === 'play'
    ) {
      const cop = this.enemies.find(
        (e) =>
          e.type === 'PPS' && e.alive &&
          Math.abs(e.state.x - this.courier.state.x) < 32 &&
          Math.abs(e.state.y - this.courier.state.y) < 12,
      );
      if (cop) {
        this.mode = 'arrest';
        const first = arrestOptions(this.save).findIndex((o) => o.available);
        this.arrestSelected = first < 0 ? 1 : first;
        this.audio.playSfx('siren');
      }
    }

    // толкнул прохожего на бегу — игру НЕ останавливаем, даём окно извиниться
    if (
      this.mode === 'play' &&
      this.bumpTarget === null &&
      this.bumpCooldown <= 0 &&
      Math.abs(this.courier.state.vx) + Math.abs(this.courier.state.vy) > 40
    ) {
      const civ = this.civilians.find(
        (c) =>
          c.alive && !c.hostile &&
          Math.abs(c.state.x - this.courier.state.x) < 16 &&
          Math.abs(c.state.y - this.courier.state.y) < 14,
      );
      if (civ) {
        const pushDir = this.courier.state.vx !== 0 ? Math.sign(this.courier.state.vx) : this.courier.state.facing;
        civ.shove(pushDir); // отшатывается от толчка
        this.bumpTarget = civ;
        this.bumpTimer = 2.5;
        this.bumpCooldown = 6;
        this.audio.playSfx('step');
      }
    }

    // окно извинения: не успел — прохожий либо полезет в драку, либо отругает
    if (this.bumpTarget) {
      this.bumpTimer -= dt;
      const c = this.bumpTarget;
      if (!c.alive || c.hostile) {
        this.bumpTarget = null;
      } else if (this.bumpTimer <= 0) {
        this.bumpTarget = null;
        this.bumpCooldown = 8;
        if (Math.random() < 0.5) {
          c.becomeHostile(); // полез в драку
          this.save = { ...this.save, karma: Math.max(-100, this.save.karma - 5) };
          this.say(c, 'АХ ТЫ Ж!');
          this.shake = Math.max(this.shake, 3);
          this.audio.playSfx('knuckles_crack');
        } else {
          this.say(c, 'СМОТРИ, КУДА ИДЁШЬ!'); // просто отругал
        }
      }
    }

    // пьяница: сцена закрыта, когда он либо добит в 'dead', либо успел убежать
    if (this.save.currentAct === 0 && !this.drunkAfterOpened && (this.drunkFled || this.drunkKnockedOut)) {
      this.drunkAfterOpened = true;
      this.openDialog('dlg_act0_drunk_after');
    }

    if (this.save.currentAct === 0 && this.save.flags['act0_order3_done'] && !this.finaleOpened) {
      this.finaleOpened = true;
      this.openDialog('dlg_act0_finale');
    }

    // таймер доставки (Акт 0): тикает, пока есть невыполненные заказы
    if (this.save.currentAct === 0 && this.deliveriesDone < ORDER_COUNT) {
      this.orderDeadline = Math.max(0, this.orderDeadline - dt);
    }

    // секретные зоны: награда за вход (docs/16 §5.5)
    for (const z of act.zones) {
      if (!/SECRET|STASH/.test(z.id) || this.rewardedZones.has(z.id)) continue;
      if (this.courier.state.x >= z.x && this.courier.state.x <= z.x + z.w) {
        this.rewardedZones.add(z.id);
        this.save = { ...this.save, money: this.save.money + 1500 };
        this.audio.playSfx('cash');
        this.spawnHit(this.courier.state.x, this.courier.state.y - 16, '#ffd166', 8);
      }
    }

    // воспоминание по зоне (вход в зону)
    const zone = act.zones.find((z) => this.courier.state.x >= z.x && this.courier.state.x <= z.x + z.w);
    const zoneMem = this.memory.tryTrigger(this.save, this.save.currentAct, { type: 'zone', id: zone?.id });
    if (zoneMem) {
      this.openMemory(zoneMem.id);
      return;
    }

    // Тимур-союзник (Акт VI)
    if (this.save.currentAct === 6 && this.save.flags['act6_timur_free'] && !this.timur) {
      this.timur = new TimurAlly(this.courier.state.x - 40, this.courier.state.y);
    }
    if (this.timur) {
      if (this.timur.updateAI(dt) && this.boss && this.boss.alive) {
        this.boss.stunFromAlly(1.5);
        this.spawnHit(this.boss.state.x, this.boss.state.y - 24, '#ffd166');
      }
    }

    if (this.input.wasPressed('USE_ITEM')) this.useItem();

    if (this.input.wasPressed('INTERACT')) {
      if (this.save.vehicle) this.save = { ...this.save, vehicle: null }; // слезает для взаимодействия
      // извиниться перед толкнутым прохожим
      if (
        this.bumpTarget && this.bumpTarget.alive && !this.bumpTarget.hostile &&
        Math.abs(this.bumpTarget.state.x - this.courier.state.x) < 30
      ) {
        const c = this.bumpTarget;
        this.bumpTarget = null;
        this.bumpCooldown = 8;
        this.audio.playSfx('ui');
        this.say(c, 'ЛАДНО...');
        return;
      }
      // поднять метательный предмет (docs/16 §6.3)
      const th = this.throwables.find((t) => Math.abs(t.x - this.courier.state.x) < 16);
      if (th && !this.heldItem) {
        this.heldItem = th.kind;
        this.throwables = this.throwables.filter((t) => t !== th);
        this.audio.playSfx('ui');
        return;
      }
      // поговорить с болтающим прохожим — короткая фоновая реплика
      const talker = this.civilians.find(
        (c) =>
          c.alive && c.role === 'chat' && !c.hostile &&
          Math.abs(c.state.x - this.courier.state.x) < 22 &&
          Math.abs(c.state.y - this.courier.state.y) < 18,
      );
      if (talker) {
        this.openDialog(CHATTER[Math.floor(Math.random() * CHATTER.length)]);
        return;
      }
      const near = act.interactables.find(
        (it) => Math.abs(it.x - this.courier.state.x) < 28 && Math.abs((it.y ?? 108) - this.courier.state.y) < 16,
      );
      const mem = this.memory.tryTrigger(this.save, this.save.currentAct, {
        type: near ? 'interactable' : 'auto',
        id: near?.id,
      });
      if (mem) {
        this.openMemory(mem.id);
        return;
      }
      if (near?.dialogId && !this.openedDialogs.has(near.dialogId)) {
        // Акт 0: доставка заказа — опоздание режет награду, таймер перезапускается
        if (this.save.currentAct === 0 && near.id.startsWith('ORDER')) {
          if (this.orderDeadline <= 0) {
            const val = ORDER_VALUE[near.id] ?? 300;
            const penalty = Math.floor(val / 2);
            this.save = { ...this.save, money: Math.max(0, this.save.money - penalty) };
            this.spawnHit(this.courier.state.x, this.courier.state.y - 20, '#ff4757', 4);
            this.audio.playSfx('ui');
          }
          this.deliveriesDone = Math.min(ORDER_COUNT, this.deliveriesDone + 1);
          this.orderDeadline = DELIVERY_TIME;
        }
        this.openedDialogs.add(near.dialogId);
        this.openDialog(near.dialogId);
        return;
      }
      const triggered = this.quest.update(this.save, this.courier.state.x, near?.id).filter((id) => this.dialogReady(id));
      if (triggered.length) this.openDialog(triggered[0]);
    } else {
      const triggered = this.quest.update(this.save, this.courier.state.x).filter((id) => this.dialogReady(id));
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
    this.moneyPopups = this.moneyPopups.filter((m) => (m.life -= dt) > 0);
    for (const m of this.moneyPopups) m.y -= 26 * dt; // всплывает и гаснет
    this.speechBubbles = this.speechBubbles.filter((b) => (b.life -= dt) > 0);
    for (const b of this.speechBubbles) b.y -= 6 * dt; // реплики прохожих слегка всплывают

    this.courier.rage = isRageUnlocked(this.save);
    // активация «Ярости»: вспышка + сердцебиение (docs/16 §7.3)
    if (this.courier.rage && !this.prevRage) {
      this.rageFlash = 2;
      this.audio.playSfx('rage_heartbeat');
      this.shake = Math.max(this.shake, 6);
    }
    this.prevRage = this.courier.rage;

    // пассивный спад Розыска (10 игр. мин → −1)
    this.save = this.karma.tick(this.save, dt / 30);

    // сирена при росте розыска (docs/16 §8.1)
    if (this.save.policeHeat > this.lastHeat) {
      this.audio.playSfx(this.save.policeHeat >= 2 ? 'police_sirens' : 'siren');
    }
    this.lastHeat = this.save.policeHeat;

    // таймер идёт всегда (с Акта 0)
    this.save = this.timer.tick(this.save, dt);
    if (this.timer.checkFail(this.save, false)) {
      this.mode = 'gameover';
      return;
    }

    this.save = {
      ...this.save,
      hp: this.courier.state.hp,
      stamina: this.courier.stamina,
      hunger: this.courier.hunger,
    };
  }

  /** Диалог после победы над боссом (по типу; SUV — отдельная фаза командира). */
  private bossAfterDialogFor(type: BossType, id: string): string | null {
    switch (type) {
      case 'BOSS_COLLECTOR':
        if (this.collectorAfterOpened) return null;
        this.collectorAfterOpened = true;
        return 'dlg_collector_act1_after';
      case 'BOSS_TORPEDA':
        return 'dlg_torpeda_fight_win';
      case 'BOSS_BODYGUARD':
        return 'dlg_bodyguard_after';
      case 'BOSS_COMMANDER':
        return id.startsWith('suv') ? 'dlg_act4_escape' : 'dlg_act4_suv';
      case 'BOSS_BRIDGE':
        return 'dlg_act5_boss_after';
      case 'BOSS_BERGMAN':
        return 'dlg_act6_escape';
      default:
        return null;
    }
  }

  /** Нападение на прохожего: −карма/+розыск, он случайно дерётся или убегает. */
  private assaultCivilian(c: Civilian): void {
    const out = resolveBump('fight');
    this.save = {
      ...this.save,
      karma: Math.max(-100, Math.min(100, this.save.karma + out.karma)),
      policeHeat: Math.min(3, this.save.policeHeat + out.heat),
    };
    if (out.response === 'fight') c.becomeHostile();
    else c.flee();
    this.shake = Math.max(this.shake, 4);
  }

  private applyHitFeedback(hit: HitResult): void {
    const enemy = this.enemies.find((e) => e.id === hit.targetId);
    if (enemy) {
      enemy.hitFlash = hit.flashFrames;
      enemy.hitFlashColor = hit.flashColor;
      if (enemy.wasBeaten) return; // труп на снегу: касание не оживляет и не платит дважды
      // добит насмерть (в т.ч. догнанный в бегстве): нокаут + дроп на месте,
      // тело остаётся лежать на снегу до конца акта. Флаг — ДО knockDown().
      if (!enemy.alive || enemy.catchable) {
        enemy.wasBeaten = true; // defeat() увидит флаг и не воскресит тело
        enemy.knockDown(); // hp обнуляется ниже, если ещё был жив
        enemy.state.hp = 0;
        enemy.alive = false;
        enemy.fleeing = false;
        const drop = enemy.defeat(); // фиксирует дроп, сбрасывает бегство
        if (drop > 0) {
          this.save = { ...this.save, money: this.save.money + drop };
          this.spawnMoneyPopup(enemy.state.x, enemy.state.y - 18, drop);
        }
        enemy.hitFlash = 6;
        if (enemy.type === 'DRUNK') this.drunkKnockedOut = true;
        return;
      }
      if (enemy.defeated) return; // бегущего можно бить (вспышка), но не валить заново
      if (hit.knockdown) {
        enemy.knockDown();
        enemy.hitFlash = 6; // нокаут — красная вспышка 6 кадров (docs/16 §1.3)
      } else if (hit.damage > 0) {
        enemy.stun(hit.hitstun / 60);
      }
      return;
    }
    if (this.boss && this.boss.id === hit.targetId) {
      this.boss.hitFlash = hit.flashFrames;
      this.boss.hitFlashColor = hit.flashColor;
    }
    const civ = this.civilians.find((c) => c.id === hit.targetId);
    if (civ) {
      civ.hitFlash = hit.flashFrames;
      civ.hitFlashColor = hit.flashColor;
      // побеждённый прохожий — дроп денег (один раз)
      if (!civ.alive && civ.aiState !== 'down') {
        const money = civ.knock();
        this.save = { ...this.save, money: this.save.money + money };
        this.spawnMoneyPopup(civ.state.x, civ.state.y - 16, money);
      }
    }
  }

  private onCombatEvent(ev: CombatEvent): void {
    if (ev.type === 'hit') this.spawnHit(ev.x, ev.y, '#ffd166');
    else if (ev.type === 'knockdown') {
      this.shake = Math.max(this.shake, 6);
      this.spawnHit(ev.x, ev.y, '#dfe6e9', 10); // снежная пыль (docs/16 §1.5)
    } else if (ev.type === 'hitstop') this.shake = Math.max(this.shake, 4);
    else if (ev.type === 'block') {
      this.audio.playSfx('shield_clang');
      this.spawnHit(ev.x, ev.y, '#8894c4', 3);
    }
  }

  private breakObjects(): void {
    for (const o of this.objects) {
      if (o.broken) continue;
      if (Math.abs(o.x - this.courier.state.x) < 30 && Math.abs(o.y - this.courier.state.y) <= 12) {
        o.broken = true;
        if (o.drop === 'throwable') {
          // метательный предмет падает на землю — поднять E (docs/16 §6.3)
          this.throwables.push({ id: `th_${o.x}_${o.y}`, x: o.x, y: o.y, kind: o.kind });
        } else if (o.drop === 'mandarin') {
          this.courier.hunger = Math.min(100, this.courier.hunger + 15);
          this.courier.state.hp = Math.min(100, this.courier.state.hp + 20);
        } else {
          this.save = { ...this.save, money: this.save.money + 800 };
        }
        this.spawnHit(o.x, o.y, o.kind === 'crate' ? '#7a5a30' : '#4a5a6a', 8);
        this.audio.playSfx(o.kind === 'crate' ? 'hit' : 'glass_break');
      }
    }
  }

  /** Съесть/использовать расходник из инвентаря (docs/16 §6.2). */
  private useItem(): void {
    const item = firstUsableItem(this.save.inventory);
    if (!item) {
      this.audio.playSfx('ui');
      return;
    }
    const eff = ITEM_EFFECTS[item];
    if (eff) {
      this.courier.state.hp = Math.min(this.courier.state.maxHp, this.courier.state.hp + eff.hp);
      this.courier.hunger = Math.min(100, this.courier.hunger + eff.hunger);
    }
    this.save = { ...this.save, inventory: this.save.inventory.filter((i) => i !== item) };
    this.audio.playSfx('cash');
    this.spawnHit(this.courier.state.x, this.courier.state.y - 16, '#2ed573', 6);
  }

  /** Автозак приезжает и высаживает ОМОН (Розыск 3). */
  private spawnPaddyWagon(): void {
    this.paddyWagons.push({ x: this.camera.x - 70, y: ROAD_Y + 10, dropped: false });
  }

  private spawnHit(x: number, y: number, color: string, count = 5): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 60, life: 0.3, color });
    }
  }

  /** Всплывающий «+N ₽» / «-N ₽» над местом дропа/потери денег. */
  private spawnMoneyPopup(x: number, y: number, amount: number): void {
    if (amount === 0) return;
    const text = amount > 0 ? `+${formatMoney(amount)} ₽` : `-${formatMoney(-amount)} ₽`;
    this.moneyPopups.push({ x, y, text, life: 1.2, color: amount > 0 ? '#ffd166' : '#ff4757' });
  }

  /** Всплывающая реплика прохожего над головой. */
  private say(c: Civilian, text: string): void {
    this.speechBubbles.push({ x: c.state.x, y: c.state.y - 30, text, life: 2.2 });
  }

  private targets(): Actor[] {
    const t: Actor[] = [...this.enemies];
    if (this.boss) t.push(this.boss);
    for (const c of this.civilians) if (c.hostile && c.alive) t.push(c); // дерущиеся прохожие
    return t;
  }

  /** Волна врагов из диалога (onEnd combat_wave, docs/16 §5.1). */
  private spawnCombatWave(name: string): void {
    const x = this.courier.state.x;
    const y = this.courier.state.y;
    const spawn = (type: EnemyType, i: number): void => {
      const ey = Math.max(116, Math.min(164, y + (i % 2 === 0 ? -10 : 10)));
      this.enemies.push(new Enemy(`cw_${name}_${i}_${Math.floor(this.time * 60)}`, type, this.spawnEdgeX(x, i), ey));
    };
    if (name === 'police_squad') {
      spawn('PPS', 0);
      spawn('PPS', 1);
    } else if (name === 'embankment_guards_3') {
      spawn('BRIGADIER', 0);
      spawn('CLUB_GUARD', 1);
    } else {
      spawn('CLUB_GUARD', 0);
      spawn('CLUB_GUARD', 1);
    }
    this.audio.playSfx('knuckles_crack');
  }

  /** Обучающая подсказка из диалога (onEnd tutorial). */
  private showTutorial(key: string): void {
    const texts: Record<string, string> = {
      move: 'Движение: WASD / стрелки · Shift — бег',
      interact: 'E — взаимодействовать',
      combat: 'Z — удары серией · X — короб · C — уклон',
      hunger: 'Еда восстанавливает силы — Q',
      transport: 'Транспорт быстрее; удар/прыжок — слезть',
      route_switch: 'Проезжая часть сверху быстрее, но под колёсами',
    };
    this.tutorialText = texts[key] ?? '';
    this.tutorialTimer = this.tutorialText ? 6 : 0;
  }

  /** Чекпоинт перед боссом + автосейв (docs/16 §7.1). */
  private setBossCheckpoint(): void {
    this.save = {
      ...this.save,
      checkpoint: { act: this.save.currentAct, x: this.courier.state.x, timeMinutes: this.save.timeMinutes },
    };
    this.saves.save(this.save);
  }

  /**
   * Точка появления бойца: чуть за краем кадра, откуда он дошагает в кадр.
   * Справа — если игрок не прижат к правому краю экрана, иначе слева.
   */
  private spawnEdgeX(playerX: number, index = 0, spread = 0): number {
    const rightRoom = this.camera.x + VIEW_W - playerX;
    const fromRight = rightRoom >= 40;
    const base = fromRight ? this.camera.x + VIEW_W + SPAWN_MARGIN : this.camera.x - SPAWN_MARGIN;
    return base + (fromRight ? 1 : -1) * (index * spread);
  }

  /**
   * Реплика, привязанная к зоне со спавном врага, ждёт, пока боец уверенно
   * войдёт в кадр и сократит дистанцию (75–90 px) либо пройдёт ~1.1 сек шага.
   */
  private dialogReady(nodeId: string): boolean {
    if (this.actWavesJustSpawned === 0) return true;
    if (this.deferredDialogs.has(nodeId)) return true;
    const approach = this.actWavesJustSpawned * (1 / 60);
    const enemy = this.enemies.find((e) => e.alive && !e.defeated);
    const closeEnough = enemy !== undefined && Math.abs(enemy.state.x - this.courier.state.x) <= DIALOG_APPROACH_DIST;
    if (approach < DIALOG_APPROACH_TIME && !closeEnough) {
      this.quest.unfire(nodeId); // зона вошла раньше врага — подержим реплику
      return false;
    }
    this.deferredDialogs.add(nodeId);
    return true;
  }

  private spawnWaves(act: ActConfig): void {
    for (let i = 0; i < act.waves.length; i++) {
      const wave = act.waves[i];
      if (this.firedWaves.has(i) || this.courier.state.x < wave.triggerX) continue;
      this.firedWaves.add(i);
      // волна с lockCamera держит камеру до зачистки (docs/16 §5.2)
      if (wave.lockCamera && this.cameraLockX === null) this.cameraLockX = this.camera.x;
      if (this.enemies.length === 0) this.actWavesJustSpawned = 0; // считается только подошедшая волна
      for (const s of wave.spawns) {
        // бойцы выходят из-за края кадра и сами дошагивают к игроку
        const spawnX = (index: number, spread = 24): number => this.spawnEdgeX(this.courier.state.x, index, spread);
        if (s.type === 'DYNAMIC_BY_HEAT') {
          const count = dynamicSpawn(this.save.policeHeat);
          for (let k = 0; k < count; k++) {
            this.enemies.push(new Enemy(`pps_${i}_${k}`, 'PPS', spawnX(k), s.y));
          }
        } else if (s.type === 'SUV') {
          // Акт IV, фаза 2: внедорожник командира — таран (docs/16 §4.4)
          this.boss = new Boss(`suv_${i}`, 'BOSS_COMMANDER', this.courier.state.x + s.offsetX, s.y);
          this.audio.playSfx('engine_roar');
          this.setBossCheckpoint();
        } else if (s.type.startsWith('BOSS_')) {
          this.boss = new Boss(`boss_${i}`, s.type as never, this.courier.state.x + s.offsetX, s.y);
          this.setBossCheckpoint();
        } else {
          this.enemies.push(new Enemy(`e_${i}_${s.type}`, s.type as never, spawnX(0), s.y));
        }
      }
    }
  }

  private damagePlayer(dmg: number, soft = false): void {
    if (this.combat.isInvulnerable('courier')) return;
    this.courier.takeDamage(dmg);
    this.combat.setInvulnerable('courier', 35);
    this.hurtTimer = 0.25;
    this.spawnHit(this.courier.state.x, this.courier.state.y - 12, '#ff4757', 6);
    this.audio.playSfx('hit_heavy');
    if (!this.courier.alive) {
      if (soft) {
        // побои от прохожего: не смерть — теряешь деньги и встаёшь
        const lost = Math.min(this.save.money, 400 + Math.floor(Math.random() * 600)); // 400..1000
        this.save = { ...this.save, money: this.save.money - lost };
        this.courier.state.hp = Math.floor(this.courier.state.maxHp * 0.35);
        this.courier.alive = true;
        this.spawnMoneyPopup(this.courier.state.x, this.courier.state.y - 16, -lost);
        // прохожий получил своё — разбегаются
        for (const c of this.civilians) if (c.hostile) c.flee();
      } else {
        this.mode = 'death';
        this.deathTimer = 0;
      }
    }
  }

  private render(_alpha: number): void {
    const ctx = this.ctx;
    // базовый трансформ кадра: логические 320×180 → физические 640×360
    ctx.setTransform(RENDER_SCALE, 0, 0, RENDER_SCALE, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0d1326';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // подэкраны меню — рисуются без игрового мира (курьер может быть ещё не создан)
    if (this.mode === 'actselect' || this.mode === 'achievements' || this.mode === 'gallery' || this.mode === 'phone') {
      if (this.mode === 'actselect') {
        renderActSelect(
          ctx,
          ACTS.map((a) => ({ act: a.actId, title: a.title, unlocked: this.isActUnlocked(a.actId) })),
          this.subSelected,
        );
        renderHint(ctx, 'ENTER — выбрать · ESC — назад', true);
      } else if (this.mode === 'achievements') {
        renderAchievements(ctx, this.unlockedAchievements, this.subSelected);
      } else if (this.mode === 'gallery') {
        renderGallery(
          ctx,
          this.memory.all().map((m) => ({ id: m.id, title: m.title, seen: this.save.memories.includes(m.id) })),
          this.subSelected,
        );
        renderHint(ctx, 'ESC — назад', true);
      } else {
        ctx.fillStyle = COLORS.bg;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        renderPhone(ctx, {
          title: 'КУРЬЕР · СМЕНА',
          lines: [
            `Акт ${this.save.currentAct}: ${ACTS[this.save.currentAct].title}`,
            `Деньги: ${formatMoney(this.save.money)} ₽`,
            `Карма: ${this.save.karma} · Розыск: ${this.save.policeHeat}/3`,
            `Воспоминаний: ${this.save.memories.length}/7`,
            `Достижений: ${this.unlockedAchievements.length}/${ACHIEVEMENTS_CACHE.length}`,
          ],
        });
        renderHint(ctx, 'ESC — назад', true);
      }
      return;
    }

    if (this.mode === 'title') {
      if (this.titleScreen === 'settings') {
        renderSettings(ctx, this.settings, this.settingsSelected);
        renderHint(ctx, '←→ — менять · ENTER — управление · ESC — назад', true);
        this.renderSnow(ctx);
        return;
      }
      if (this.titleScreen === 'controls') {
        renderControls(ctx, this.settingsSelected);
        this.renderSnow(ctx);
        return;
      }
      if (this.menuBg) {
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.menuBg, 0, 0, VIEW_W, VIEW_H);
        ctx.imageSmoothingEnabled = prev;
        // полупрозрачная подложка, чтобы текст меню читался
        ctx.fillStyle = 'rgba(6, 8, 15, 0.45)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      renderTitle(ctx, TITLE_ITEMS, this.titleSelected, !!this.menuBg, this.time);
      renderHint(ctx, 'выбор · ENTER — старт', true);
      this.renderSnow(ctx);
      return;
    }

    this.renderWorld(ctx);
    this.renderSnow(ctx);

    // «Ярость»: красная пульсирующая рамка 2 с (docs/16 §7.3)
    if (this.rageFlash > 0 && this.settings.flashes) {
      const a = Math.max(0, Math.min(1, this.rageFlash)) * (0.5 + 0.5 * Math.sin(this.time * 20));
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = '#ff4757';
      const t = 4;
      ctx.fillRect(0, 0, VIEW_W, t);
      ctx.fillRect(0, VIEW_H - t, VIEW_W, t);
      ctx.fillRect(0, 0, t, VIEW_H);
      ctx.fillRect(VIEW_W - t, 0, t, VIEW_H);
      ctx.globalAlpha = 1;
    }

    // виньетка — тонким слоем поверх мира, но ДО HUD: дом не перекрывает «ДОЛГ»
    renderPostHudAtmosphere(ctx);
    renderHUD(ctx, this.save);

    if (this.mode === 'pause') {
      renderPause(ctx, ['ПРОДОЛЖИТЬ', 'ВОСПОМИНАНИЯ', 'ТЕЛЕФОН', 'НАСТРОЙКИ', 'В МЕНЮ'], this.pauseSelected);
    }

    if (this.mode === 'play') {
      const act = ACTS[this.save.currentAct];
      const near = act.interactables.find(
        (it) =>
          Math.abs(it.x - this.courier.state.x) < 28 &&
          Math.abs((it.y ?? 108) - this.courier.state.y) < 16 &&
          it.dialogId &&
          !this.openedDialogs.has(it.dialogId),
      );
      const nearThrowable = this.throwables.find((t) => Math.abs(t.x - this.courier.state.x) < 16);
      const nearTalker = this.civilians.find(
        (c) =>
          c.alive && c.role === 'chat' && !c.hostile &&
          Math.abs(c.state.x - this.courier.state.x) < 22 &&
          Math.abs(c.state.y - this.courier.state.y) < 18,
      );
      const camX = Math.floor(this.camera.x);
      // подсказки [E]/[X] рисуются рядом с самим объектом, а не внизу экрана
      if (this.bumpTarget && this.bumpTarget.alive) {
        drawText(ctx, '[E] ИЗВИНИТЬСЯ', Math.floor(this.bumpTarget.state.x - camX), this.bumpTarget.state.y - 34, 'center', '#ffd166');
      } else if (this.heldItem) {
        drawText(ctx, '[X]', Math.floor(this.courier.state.x - camX), this.courier.state.y - 36, 'center', '#ffd166');
      } else if (nearThrowable) {
        drawText(ctx, '[E]', Math.floor(nearThrowable.x - camX), nearThrowable.y - 14, 'center', '#ffd166');
      } else if (near) {
        drawText(ctx, '[E]', Math.floor(near.x - camX), (near.y ?? 108) - 30, 'center', '#ffd166');
      } else if (nearTalker) {
        drawText(ctx, '[E]', Math.floor(nearTalker.state.x - camX), nearTalker.state.y - 30, 'center', '#ffd166');
      }

      // журнал заданий: значок коробки → раскрывается по Tab
      const obj = this.objectives();
      if (this.questsOpen) {
        const w = 158;
        const h = 16 + obj.length * 10;
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = COLORS.panel;
        ctx.fillRect(4, 20, w, h);
        ctx.globalAlpha = 1;
        ctx.fillStyle = COLORS.border;
        ctx.fillRect(4, 20, w, 1);
        ctx.fillRect(4, 20 + h - 1, w, 1);
        drawText(ctx, 'ЗАДАНИЯ', 8, 23, 'left', COLORS.accent);
        for (let i = 0; i < obj.length; i++) drawText(ctx, obj[i], 8, 34 + i * 10, 'left', COLORS.text);
      } else {
        // значок коробки + подсказка Tab
        ctx.fillStyle = '#ff7b00';
        ctx.fillRect(4, 24, 6, 5);
        ctx.fillStyle = '#e56b00';
        ctx.fillRect(4, 29, 6, 1);
        drawText(ctx, 'Tab', 14, 24, 'left', COLORS.dim);
      }
    }

    if (this.mode === 'dialog' && this.dialog) {
      const lines = this.dialog.lines;
      if (this.dialog.lineIndex < lines.length) {
        const line = lines[this.dialog.lineIndex];
        const progress = typewriter(line.text.length, this.dialogLineTime, DIALOG_CPS);
        renderDialogBox(ctx, { speaker: line.speaker, text: line.text, progress });
      } else if (this.dialog.choices.length > 0) {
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
    if (this.mode === 'ending') {
      renderEnding(ctx, this.save.ending ?? 'neutral');
      renderHint(ctx, 'ENTER — в меню', true);
    }
    if (this.mode === 'arrest') {
      renderArrest(ctx, 'ЗАДЕРЖАНИЕ', arrestOptions(this.save), this.arrestSelected);
    }
    if (this.achievementToastTimer > 0) {
      ctx.globalAlpha = Math.min(1, this.achievementToastTimer);
      drawText(ctx, this.achievementToast, VIEW_W / 2, 24, 'center', '#ffd166');
      ctx.globalAlpha = 1;
    }

    // отсечка акта — титульная карточка
    if (this.actCardTimer > 0) {
      ctx.globalAlpha = Math.min(1, this.actCardTimer / 0.5);
      ctx.fillStyle = '#06080f';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      drawText(ctx, 'МОСКВА · НОВОГОДНЯЯ НОЧЬ', VIEW_W / 2, VIEW_H / 2 - 8, 'center', '#dfe6e9');
      drawText(ctx, ACTS[this.save.currentAct].title, VIEW_W / 2, VIEW_H / 2 + 6, 'center', '#ff7b00');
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
    // тряска экрана (отключается в настройках)
    const sh = this.settings.screenShake ? this.shake : 0;
    const sx = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    const sy = sh > 0 ? (Math.random() - 0.5) * sh : 0;
    ctx.save();
    ctx.translate(sx, sy);
    const camX = Math.floor(this.camera.x); // целые координаты — без мерцания фона

    drawActBackground(ctx, camX, this.save.currentAct, ACTS[this.save.currentAct].buildings);

    // уличные предметы (screen space — сами вычитают camX)
    const act = ACTS[this.save.currentAct];
    drawProps(ctx, camX, this.save.currentAct, this.camera.levelLength);


    ctx.save();
    ctx.translate(-camX, 0);

    // интерактивы: двери/метро/самокат/такси + маркер, пока не использованы (world space)
    for (const it of act.interactables) {
      const sx = it.x - Math.floor(this.camera.x);
      if (sx < -30 || sx > 350) continue;
      const active = !!it.dialogId && !this.openedDialogs.has(it.dialogId);
      drawInteractable(ctx, it.x, it.y ?? 108, it.id, this.time, active);
    }

    // мандарины
    for (const m of this.mandarins) if (!m.taken) drawMandarin(ctx, m.x, m.y, this.time);

    // разбиваемые ящики/урны
    for (const o of this.objects) {
      if (o.broken) continue;
      drawBreakable(ctx, o.x, o.y, o.kind);
    }

    // метательные предметы на земле
    for (const t of this.throwables) {
      ctx.fillStyle = '#8a7a4a';
      ctx.fillRect(t.x - 3, t.y - 4, 6, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(t.x - 1, t.y - 6, 2, 2); // блик-подсказка
    }

    // транспорт на проезжей части — двусторонний (фары по ходу, габариты сзади)
    for (const car of this.roadCars) {
      const x = car.x;
      const y = car.y;
      const d = car.dir; // 1 вправо, -1 влево
      const body = car.color;
      if (car.kind === 'bus') {
        ctx.fillStyle = body;
        ctx.fillRect(x - 32, y - 14, 64, 13);
        ctx.fillStyle = '#0d1326';
        for (let wx = x - 27; wx < x + 28; wx += 6) ctx.fillRect(wx, y - 12, 4, 5);
        ctx.fillStyle = '#ffd166'; // фары по ходу
        ctx.fillRect(x + d * 33 - 2, y - 9, 2, 2);
        ctx.fillRect(x + d * 33 - 2, y - 4, 2, 2);
        ctx.fillStyle = '#0a0c12'; // колёса
        ctx.fillRect(x - 24, y, 5, 3);
        ctx.fillRect(x + 20, y, 5, 3);
        ctx.fillStyle = '#c0392b'; // габариты сзади
        ctx.fillRect(x - d * 32, y - 9, 1, 2);
      } else if (car.kind === 'truck') {
        // кабина по ходу, фургон сзади
        ctx.fillStyle = body;
        ctx.fillRect(x - 28, y - 13, 56, 12); // фургон
        ctx.fillStyle = '#1a2434';
        ctx.fillRect(x - 22, y - 11, 44, 8);
        ctx.fillStyle = '#2a3a4a';
        ctx.fillRect(x + d * 24, y - 16, 12, 8); // кабина
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x + d * 34 - 2, y - 14, 2, 2);
        ctx.fillRect(x + d * 34 - 2, y - 9, 2, 2);
        ctx.fillStyle = '#0a0c12';
        ctx.fillRect(x - 20, y, 5, 3);
        ctx.fillRect(x + 10, y, 5, 3);
        ctx.fillRect(x + 26, y, 5, 3);
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(x - d * 29, y - 9, 1, 2);
      } else {
        // легковой
        ctx.fillStyle = body;
        ctx.fillRect(x - 20, y - 12, 40, 12); // кузов
        ctx.fillStyle = '#0d1326';
        ctx.fillRect(x - 14, y - 16, 20, 5); // кабина
        ctx.fillStyle = '#ffd166'; // фары по ходу
        ctx.fillRect(x + d * 21 - 2, y - 8, 2, 2);
        ctx.fillRect(x + d * 21 - 2, y - 3, 2, 2);
        ctx.fillStyle = '#0a0c12'; // колёса
        ctx.fillRect(x - 14, y, 5, 3);
        ctx.fillRect(x + 10, y, 5, 3);
        ctx.fillStyle = '#c0392b'; // габариты сзади
        ctx.fillRect(x - d * 20, y - 8, 1, 2);
      }
    }

    // автозаки (ОМОН): тёмный фургон с мигалкой
    for (const w of this.paddyWagons) {
      const y = w.y;
      ctx.fillStyle = '#1a2434';
      ctx.fillRect(w.x - 26, y - 14, 52, 13); // кузов
      ctx.fillStyle = '#0d1326';
      ctx.fillRect(w.x - 20, y - 12, 40, 8);
      ctx.fillStyle = '#2a3a4a';
      ctx.fillRect(w.x + 20, y - 16, 10, 8); // кабина
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(w.x + 28, y - 14, 2, 2);
      ctx.fillStyle = '#ff4757'; // мигалка
      ctx.fillRect(w.x + 24, y - 19, 3, 3);
      ctx.fillStyle = '#0a0c12';
      ctx.fillRect(w.x - 16, y, 5, 3);
      ctx.fillRect(w.x + 12, y, 5, 3);
    }

    // сущности: тень + спрайт, сортировка по глубине (y)
    interface Draw {
      y: number;
      draw: () => void;
    }
    const list: Draw[] = [];
    let ci = 0;
    for (const c of this.civilians) {
      const idx = ci++;
      if (c.alive) {
        list.push({
          y: c.state.y,
          draw: () => {
            drawShadow(ctx, c.state.x, c.state.y, 6);
            drawCivilian(
              ctx,
              c.state.x,
              c.state.y,
              c.state.facing,
              this.time * 6,
              idx,
              this.settings.flashes && c.hitFlash > 0 ? c.hitFlashColor : undefined,
              c.role,
              c.shoveTimer > 0 ? 'hurt' : undefined,
            );
          },
        });
      }
    }
    for (const e of this.enemies) {
      // поверженные тела рисуются лежащими на снегу, а не исчезают
      list.push({
        y: e.state.y,
        draw: () => {
          drawShadow(ctx, e.state.x, e.state.y, e.knockedDown ? 8 : 6);
          drawEnemy(
            ctx,
            e.type,
            e.state.x,
            e.state.y,
            e.state.facing,
            this.time * 6,
            e.knockedDown,
            e.aiState === 'hitstun',
            e.telegraphing,
            this.settings.flashes && e.hitFlash > 0 ? e.hitFlashColor : undefined,
            e.attackPhase === 'active',
            e.falling,
          );
        },
      });
    }
    const boss = this.boss;
    if (boss && boss.alive) {
      list.push({
        y: boss.state.y,
        draw: () => {
          drawShadow(ctx, boss.state.x, boss.state.y, 10);
          drawBoss(
            ctx,
            boss.spec.type,
            boss.state.x,
            boss.state.y,
            boss.state.facing,
            boss.phaseState === 'telegraph',
            this.settings.flashes && boss.hitFlash > 0 ? boss.hitFlashColor : undefined,
            boss.phase,
            boss.phaseState === 'active',
          );
        },
      });
    }
    const timur = this.timur;
    if (timur && timur.alive) {
      list.push({
        y: timur.state.y,
        draw: () => {
          drawShadow(ctx, timur.state.x, timur.state.y, 6);
          drawAlly(ctx, timur.state.x, timur.state.y, timur.state.facing, this.time * 6);
        },
      });
    }
    list.push({
      y: this.courier.state.y,
      draw: () => {
        drawShadow(ctx, this.courier.state.x, this.courier.state.y, 6);
        drawCourier(
          ctx,
          this.courier.state.x,
          this.courier.state.y - this.courier.state.z,
          this.courier.state.facing,
          this.time * 6,
          this.attackPose(),
          this.combat.isInvulnerable('courier'),
          this.settings.flashes && this.hurtTimer > 0.12 ? '#ff4757' : undefined,
        );
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();

    // предмет в руках — над головой курьера
    if (this.heldItem) {
      ctx.fillStyle = '#8a7a4a';
      ctx.fillRect(this.courier.state.x - 2, this.courier.state.y - this.courier.state.z - 28, 4, 3);
    }

    // частицы ударов
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
    ctx.globalAlpha = 1;

    // всплывающие «+N ₽»
    if (this.moneyPopups.length > 0) {
      for (const m of this.moneyPopups) {
        ctx.globalAlpha = Math.min(1, m.life);
        drawPixText(ctx, m.text, m.x, m.y, 'center', m.color);
      }
      ctx.globalAlpha = 1;
    }

    // реплики прохожих («СМОТРИ, КУДА ИДЁШЬ!») на тёмной плашке
    for (const b of this.speechBubbles) {
      const bw = b.text.length * 6;
      ctx.globalAlpha = Math.min(1, b.life);
      ctx.fillStyle = 'rgba(6,8,15,0.82)';
      ctx.fillRect(Math.floor(b.x - bw / 2 - 3), Math.floor(b.y - 2), bw + 6, 11);
      drawPixText(ctx, b.text, b.x, b.y, 'center', '#ffd166');
    }
    ctx.globalAlpha = 1;

    ctx.restore(); // мир
    ctx.restore(); // тряска

    // припаркованные у обочины машины — ближний план, поверх тротуара и урн
    drawParkedCars(ctx, Math.floor(this.camera.x), this.save.currentAct);

    // пар изо рта у живых (холодные акты; в метро/пентхаусе выключен)
    if (this.settings.flashes) {
      const actors: BreathActor[] = [
        { x: this.courier.state.x, y: this.courier.state.y, facing: this.courier.state.facing, seed: 1 },
      ];
      if (this.timur?.alive) {
        actors.push({ x: this.timur.state.x, y: this.timur.state.y, facing: this.timur.state.facing, seed: 2 });
      }
      for (const c of this.civilians) {
        if (!c.alive) continue;
        actors.push({
          x: c.state.x, y: c.state.y, facing: c.state.facing,
          seed: 10 + Math.round(c.state.x), prone: c.shoveTimer > 0,
        });
      }
      for (const e of this.enemies) {
        if (!e.alive) continue; // пар изо рта — только у живых
        actors.push({
          x: e.state.x, y: e.state.y, facing: e.state.facing,
          seed: 100 + Math.round(e.state.x), prone: e.knockedDown,
        });
      }
      if (boss?.alive) {
        actors.push({
          x: boss.state.x, y: boss.state.y, facing: boss.state.facing,
          seed: 500, scale: 1.25, // все боссы рисуются rig.scale 1.25
        });
      }
      ctx.save();
      ctx.translate(-camX, 0);
      drawBreath(ctx, this.save.currentAct, actors, this.time);
      ctx.restore();
    }

    // атмосфера (ореолы/рефлексы/виньетка) — в экранной сетке, ДО HUD
    renderAtmosphere(ctx, Math.floor(this.camera.x), this.save.currentAct, this.camera.levelLength, this.time);
  }
}

const game = new Game();
game.start();
