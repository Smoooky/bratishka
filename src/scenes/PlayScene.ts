/**
 * Play: runs one act. Autosaves on entry (act start = checkpoint, 04 §6.1),
 * opens dialogs the world asks for, handles death, time-up and act transitions.
 */

import type { GameState } from '../core/StateMachine';
import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import { DialogRunner, type DialogHost } from '../systems/DialogSystem';
import { KarmaSystem } from '../systems/KarmaSystem';
import { WorldRenderer } from '../render/WorldRenderer';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import { ACT1_TIME_MINUTES, cloneSave, type SaveState } from '../state/SaveState';
import { World, type WorldInput } from '../world/World';
import { DialogScene } from './DialogScene';
import { DeathScene } from './DeathScene';
import { MessageScene } from './MessageScene';
import { PauseScene } from './PauseScene';
import type { Ctx, Machine, Services } from './services';

const TITLE_CARD_TICKS = 150;

export class PlayScene implements GameState<Ctx> {
  readonly name = 'Play';
  readonly world: World;
  readonly runner: DialogRunner;
  private readonly karma = new KarmaSystem();
  private readonly renderer: WorldRenderer;
  /** State at the act's checkpoint, restored on a real (non-tutorial) death. */
  private readonly checkpoint: SaveState;
  private titleTicks = 0;
  private finished = false;

  constructor(
    private readonly services: Services,
    readonly state: SaveState,
  ) {
    const act = services.content.acts.get(state.currentAct);
    if (!act) throw new Error(`Акт ${state.currentAct} не загружен`);
    if (state.checkpoint.act !== act.config.actId) state.checkpoint = { act: act.config.actId, x: act.config.startX ?? 40 };
    this.checkpoint = cloneSave(state);
    this.world = new World(act, state, this.karma);
    this.world.tutorial.enabled = services.settings.hints && act.config.tutorial;
    this.world.shakeEnabled = services.settings.screenShake;
    this.renderer = new WorldRenderer(act.config.length);
    const host: DialogHost = {
      state,
      karma: this.karma,
      sfx: (name) => services.sfx(name),
      runHook: (hook) => this.world.runHook(hook),
    };
    this.runner = new DialogRunner(services.content.dialogs, host);
  }

  enter(): void {
    void this.services.saves.save(this.state);
  }

  resume(): void {
    this.world.tutorial.enabled = this.services.settings.hints && this.world.config.tutorial;
    this.world.shakeEnabled = this.services.settings.screenShake;
  }

  update(machine: Machine): void {
    if (this.finished) return;
    this.titleTicks++;
    const input = this.services.input;

    if (input.pressed('pause')) {
      machine.push(new PauseScene(this.services));
      return;
    }

    if (this.handleEvents(machine)) return;

    if (this.world.pendingDialog) {
      const id = this.world.pendingDialog;
      this.world.pendingDialog = null;
      this.runner.start(id);
      if (this.runner.active) machine.push(new DialogScene(this.services, this.runner));
      return;
    }

    const move = input.move;
    const worldInput: WorldInput = {
      moveX: move.x,
      moveY: move.y,
      sprint: input.isDown('sprint'),
      punch: input.pressed('punch'),
      box: input.pressed('box'),
      jump: input.pressed('jump'),
      interact: input.pressed('interact'),
    };
    this.world.update(worldInput);
    this.handleEvents(machine);
  }

  /** Returns true when the scene is leaving. */
  private handleEvents(machine: Machine): boolean {
    const events = this.world.events.splice(0);
    for (const ev of events) {
      switch (ev.type) {
        case 'sfx':
          this.services.sfx(ev.name);
          break;
        case 'death':
          if (this.world.config.tutorial) {
            machine.push(new DeathScene(this.services, () => this.world.respawnSoft()));
          } else {
            machine.push(
              new DeathScene(this.services, () => {
                machine.reset(new PlayScene(this.services, cloneSave(this.checkpoint)));
              }),
            );
          }
          return true;
        case 'timeUp':
          this.finished = true;
          machine.reset(new MessageScene(this.services, 'ТЫ НЕ УСПЕЛ', ['00:00'], 'title'));
          return true;
        case 'actTransition':
          this.finished = true;
          this.transitionTo(ev.act, machine);
          return true;
      }
    }
    return false;
  }

  private transitionTo(act: number, machine: Machine): void {
    const s = this.state;
    if (act === 1 && s.currentAct === 0) s.timeMinutes = ACT1_TIME_MINUTES;
    s.currentAct = act;
    s.vehicle = s.vehicle ?? null;
    const next = this.services.content.acts.get(act);
    s.checkpoint = { act, x: next?.config.startX ?? 0 };
    if (next) {
      machine.reset(new PlayScene(this.services, s));
    } else {
      void this.services.saves.save(s);
      machine.reset(
        new MessageScene(this.services, 'ПРОДОЛЖЕНИЕ СЛЕДУЕТ', ['Акт I ещё в работе.', 'Прогресс сохранён.'], 'title'),
      );
    }
  }

  render(ctx: Ctx, alpha: number): void {
    this.renderer.render(ctx, this.world, alpha, this.services.input.lastDevice);
    if (this.titleTicks < TITLE_CARD_TICKS) {
      const fade = Math.min(1, (TITLE_CARD_TICKS - this.titleTicks) / 30);
      ctx.globalAlpha = fade;
      ctx.fillStyle = PAL.uiBg;
      ctx.fillRect(0, BASE_HEIGHT / 2 - 16, BASE_WIDTH, 26);
      setFont(ctx, 8);
      drawText(ctx, this.world.config.title, BASE_WIDTH / 2, BASE_HEIGHT / 2 - 8, PAL.warm1, 'center');
      ctx.globalAlpha = 1;
    }
  }
}
