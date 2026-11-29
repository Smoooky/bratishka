import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import type { GameState } from '../core/StateMachine';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import type { Ctx, Machine, Services } from './services';
import { TitleScene } from './TitleScene';

/** Full-screen card: game over, "to be continued". Confirm goes back to the title. */
export class MessageScene implements GameState<Ctx> {
  readonly name = 'Message';
  private ticks = 0;

  constructor(
    private readonly services: Services,
    private readonly title: string,
    private readonly lines: string[],
    private readonly then: 'title',
  ) {}

  update(machine: Machine): void {
    this.ticks++;
    if (this.ticks > 45 && this.services.input.pressed('confirm')) {
      this.services.input.consumeAll();
      if (this.then === 'title') machine.reset(new TitleScene(this.services));
    }
  }

  render(ctx: Ctx): void {
    ctx.fillStyle = PAL.night0;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    setFont(ctx, 8);
    drawText(ctx, this.title, BASE_WIDTH / 2, 60, PAL.warm1, 'center');
    for (const [i, line] of this.lines.entries()) drawText(ctx, line, BASE_WIDTH / 2, 84 + i * 12, PAL.snow0, 'center');
    if (this.ticks > 45) drawText(ctx, 'Enter — в меню', BASE_WIDTH / 2, 150, PAL.grey, 'center');
  }
}
