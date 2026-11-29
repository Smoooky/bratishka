import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import type { GameState } from '../core/StateMachine';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import { createNewSave, type SaveState } from '../state/SaveState';
import { Menu } from './Menu';
import { MessageScene } from './MessageScene';
import { PlayScene } from './PlayScene';
import type { Ctx, Machine, Services } from './services';

/** Title + main menu (U-02). "Продолжить" appears once a save is found. */
export class TitleScene implements GameState<Ctx> {
  readonly name = 'Title';
  private saved: SaveState | null = null;
  private warning: string | null = null;
  private machine: Machine | null = null;
  private ticks = 0;
  private readonly menu: Menu;

  constructor(private readonly services: Services) {
    this.menu = new Menu([
      { label: () => 'Новая игра', select: () => this.start(createNewSave()) },
      { label: () => 'Продолжить', enabled: () => this.saved !== null, select: () => this.saved && this.start(this.saved) },
    ]);
  }

  enter(): void {
    void this.services.saves.load().then((result) => {
      if (!result) return;
      if (result.status === 'reset') {
        this.warning = result.warning ?? null;
        return;
      }
      this.saved = result.state;
      this.menu.index = 1;
    });
  }

  update(machine: Machine): void {
    this.machine = machine;
    this.ticks++;
    this.menu.update(this.services.input);
  }

  private start(state: SaveState): void {
    if (!this.machine) return;
    this.services.input.consumeAll();
    if (this.services.content.acts.has(state.currentAct)) this.machine.reset(new PlayScene(this.services, state));
    else this.machine.reset(new MessageScene(this.services, 'ПРОДОЛЖЕНИЕ СЛЕДУЕТ', [`Акт ${state.currentAct} ещё в работе.`], 'title'));
  }

  render(ctx: Ctx): void {
    ctx.fillStyle = PAL.night0;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    // A few lit windows for mood.
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 3 === 0 ? PAL.ice : PAL.warm2;
      ctx.fillRect((i * 37) % BASE_WIDTH, 120 + ((i * 13) % 40), 2, 3);
    }
    setFont(ctx, 16);
    drawText(ctx, 'БРАТИШКА', BASE_WIDTH / 2, 36, PAL.warm0, 'center');
    setFont(ctx, 8);
    drawText(ctx, '31 декабря, 22:25', BASE_WIDTH / 2, 60, PAL.snow1, 'center');
    this.menu.render(ctx, BASE_WIDTH / 2, 92);
    if (this.warning) drawText(ctx, this.warning, BASE_WIDTH / 2, 130, PAL.alarm, 'center');
    if (Math.floor(this.ticks / 30) % 2 === 0) {
      drawText(ctx, 'Enter / A — выбрать', BASE_WIDTH / 2, 164, PAL.grey, 'center');
    }
  }
}
