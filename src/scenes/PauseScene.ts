import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import type { GameState } from '../core/StateMachine';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import { Menu } from './Menu';
import type { Ctx, Machine, Services } from './services';
import { TitleScene } from './TitleScene';

/** Pause over Play. Game time does not run here (02 §5.6). */
export class PauseScene implements GameState<Ctx> {
  readonly name = 'Pause';
  readonly overlay = true;
  private readonly menu: Menu;
  private machine: Machine | null = null;

  constructor(private readonly services: Services) {
    const s = services.settings;
    const onOff = (v: boolean) => (v ? 'вкл' : 'выкл');
    this.menu = new Menu([
      { label: () => 'Продолжить', select: () => this.close() },
      { label: () => `Подсказки: ${onOff(s.hints)}`, select: () => (s.hints = !s.hints) },
      { label: () => `Тряска экрана: ${onOff(s.screenShake)}`, select: () => (s.screenShake = !s.screenShake) },
      { label: () => 'В главное меню', select: () => this.machine?.reset(new TitleScene(services)) },
    ]);
  }

  update(machine: Machine): void {
    this.machine = machine;
    const input = this.services.input;
    if (input.pressed('pause') || input.pressed('back')) {
      this.close();
      return;
    }
    this.menu.update(input);
  }

  private close(): void {
    this.services.input.consumeAll();
    this.machine?.pop();
  }

  render(ctx: Ctx): void {
    ctx.fillStyle = 'rgba(6, 8, 15, 0.7)';
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    setFont(ctx, 8);
    drawText(ctx, 'ПАУЗА', BASE_WIDTH / 2, 48, PAL.warm1, 'center');
    this.menu.render(ctx, BASE_WIDTH / 2, 74);
  }
}
