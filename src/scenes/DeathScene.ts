import { BASE_HEIGHT, BASE_WIDTH } from '../config';
import type { GameState } from '../core/StateMachine';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import type { Ctx, Machine, Services } from './services';

/** Knock-out screen (02 §5.5). Confirm retries from the checkpoint. */
export class DeathScene implements GameState<Ctx> {
  readonly name = 'Death';
  readonly overlay = true;
  private ticks = 0;

  constructor(
    private readonly services: Services,
    private readonly retry: () => void,
  ) {}

  update(machine: Machine): void {
    this.ticks++;
    if (this.ticks > 30 && this.services.input.pressed('confirm')) {
      this.services.input.consumeAll();
      machine.pop();
      this.retry();
    }
  }

  render(ctx: Ctx): void {
    ctx.fillStyle = `rgba(6, 8, 15, ${Math.min(0.8, this.ticks / 40).toFixed(2)})`;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    setFont(ctx, 8);
    drawText(ctx, 'НОКАУТ', BASE_WIDTH / 2, 72, PAL.alarm, 'center');
    if (this.ticks > 30) drawText(ctx, 'Enter — ещё раз', BASE_WIDTH / 2, 96, PAL.snow0, 'center');
  }
}
