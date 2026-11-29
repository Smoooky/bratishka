/**
 * Dialog window over Play (05-dialogues §1): speaker, typewriter text paged to
 * the 320×180 window, and a choice list. Game time is paused while it is up.
 */

import { BASE_WIDTH } from '../config';
import type { GameState } from '../core/StateMachine';
import { PAL } from '../render/palette';
import { drawText, setFont, wrapText } from '../render/text';
import type { DialogRunner, DialogView } from '../systems/DialogSystem';
import type { Ctx, Machine, Services } from './services';

const BOX_Y = 120;
const BOX_H = 58;
const CHARS_PER_TICK = 1.5;

export class DialogScene implements GameState<Ctx> {
  readonly name = 'Dialog';
  readonly overlay = true;
  private shown: DialogView | null = null;
  private reveal = 0;
  private cursor = 0;

  constructor(
    private readonly services: Services,
    private readonly runner: DialogRunner,
  ) {}

  update(machine: Machine): void {
    const view = this.runner.view;
    if (!view) {
      this.close(machine);
      return;
    }
    if (view !== this.shown) {
      this.shown = view;
      this.reveal = 0;
      this.cursor = 0;
    }
    const input = this.services.input;
    const go = input.pressed('confirm') || input.pressed('interact') || input.pressed('punch');

    if (view.kind === 'line') {
      this.reveal += CHARS_PER_TICK;
      if (!go) return;
      if (this.reveal < view.text.length) this.reveal = view.text.length;
      else this.runner.advance();
    } else {
      if (input.pressed('up')) this.cursor = (this.cursor - 1 + view.options.length) % view.options.length;
      if (input.pressed('down')) this.cursor = (this.cursor + 1) % view.options.length;
      if (go) this.runner.choose(this.cursor);
    }
    if (!this.runner.active) this.close(machine);
  }

  render(ctx: Ctx): void {
    const view = this.shown ?? this.runner.view;
    if (!view) return;
    ctx.fillStyle = PAL.uiBg;
    ctx.fillRect(4, BOX_Y, BASE_WIDTH - 8, BOX_H);
    ctx.fillStyle = PAL.warm0;
    ctx.fillRect(4, BOX_Y, BASE_WIDTH - 8, 1);
    setFont(ctx, 8);

    if (view.kind === 'line') {
      drawText(ctx, view.speaker, 10, BOX_Y + 5, PAL.warm1);
      const visible = view.text.slice(0, Math.floor(this.reveal));
      const lines = wrapText(ctx, view.text, BASE_WIDTH - 24);
      // Wrap the full text so words don't jump while typing, then cut to `visible`.
      let left = visible.length;
      for (const [i, line] of lines.entries()) {
        if (left <= 0) break;
        drawText(ctx, line.slice(0, left), 10, BOX_Y + 18 + i * 11, PAL.white);
        left -= line.length + 1;
      }
      if (this.reveal >= view.text.length && Math.floor(Date.now() / 400) % 2 === 0) {
        drawText(ctx, '▼', BASE_WIDTH - 16, BOX_Y + BOX_H - 11, PAL.warm1);
      }
    } else {
      for (const [i, opt] of view.options.entries()) {
        const active = i === this.cursor;
        drawText(ctx, `${active ? '>' : ' '} ${opt.text}`, 10, BOX_Y + 8 + i * 13, active ? PAL.warm1 : PAL.snow0);
      }
    }
  }

  private close(machine: Machine): void {
    this.services.input.consumeAll();
    machine.pop();
  }
}
