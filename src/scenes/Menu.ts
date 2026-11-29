import type { InputManager } from '../core/InputManager';
import { PAL } from '../render/palette';
import { drawText, setFont } from '../render/text';
import type { Ctx } from './services';

export interface MenuItem {
  label: () => string;
  enabled?: () => boolean;
  select: () => void;
}

/** Vertical list driven by up/down + confirm. */
export class Menu {
  index = 0;

  constructor(readonly items: MenuItem[]) {
    this.skipDisabled(1);
  }

  update(input: InputManager): void {
    if (input.pressed('up')) this.moveBy(-1);
    if (input.pressed('down')) this.moveBy(1);
    if (input.pressed('confirm')) {
      const item = this.items[this.index];
      if (item && (item.enabled?.() ?? true)) item.select();
    }
  }

  render(ctx: Ctx, centerX: number, y: number, lineHeight = 14): void {
    setFont(ctx, 8);
    for (const [i, item] of this.items.entries()) {
      const enabled = item.enabled?.() ?? true;
      const active = i === this.index;
      const color = !enabled ? PAL.grey : active ? PAL.warm1 : PAL.snow0;
      const text = active ? `> ${item.label()} <` : item.label();
      drawText(ctx, text, centerX, y + i * lineHeight, color, 'center');
    }
  }

  private moveBy(step: number): void {
    const n = this.items.length;
    for (let k = 0; k < n; k++) {
      this.index = (this.index + step + n) % n;
      if (this.items[this.index]?.enabled?.() ?? true) return;
    }
  }

  private skipDisabled(step: number): void {
    if (!(this.items[this.index]?.enabled?.() ?? true)) this.moveBy(step);
  }
}
