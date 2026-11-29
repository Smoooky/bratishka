import { BASE_HEIGHT, BASE_WIDTH } from './config';
import { GameLoop } from './core/GameLoop';
import { InputManager } from './core/InputManager';
import { StateMachine } from './core/StateMachine';
import { loadContent, type Content } from './data/content';
import { ContentError } from './data/schema/Dialogs';
import type { PlatformAdapter } from './platform/PlatformAdapter';
import { PAL } from './render/palette';
import { drawText, setFont } from './render/text';
import { TitleScene } from './scenes/TitleScene';
import type { Ctx, Services } from './scenes/services';
import { SaveManager } from './state/SaveManager';

/**
 * Game entry point, called by main.ts with a 320×180 canvas.
 * Validates all content up front; a broken JSON shows the errors on screen
 * instead of failing later mid-act.
 */
export function startGame(canvas: HTMLCanvasElement, platform: PlatformAdapter): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');
  ctx.imageSmoothingEnabled = false;

  let content: Content;
  try {
    content = loadContent();
  } catch (err) {
    showContentError(ctx, err);
    throw err;
  }

  const input = InputManager.forBrowser();
  const services: Services = {
    input,
    saves: new SaveManager(platform),
    content,
    platform,
    settings: { hints: true, screenShake: true },
    sfx: (name) => {
      if (import.meta.env.DEV) console.debug(`[sfx] ${name}`);
    },
  };

  const machine = new StateMachine<Ctx>();
  machine.reset(new TitleScene(services));

  const loop = new GameLoop({
    update: () => {
      input.poll();
      machine.update();
    },
    render: (alpha) => {
      ctx.imageSmoothingEnabled = false;
      machine.render(ctx, alpha);
    },
  });
  loop.start();
}

function showContentError(ctx: CanvasRenderingContext2D, err: unknown): void {
  ctx.fillStyle = PAL.night0;
  ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
  setFont(ctx, 8);
  drawText(ctx, 'Ошибка контента', 6, 6, PAL.alarm);
  const lines = err instanceof ContentError ? err.problems : [String(err)];
  for (const [i, line] of lines.slice(0, 14).entries()) drawText(ctx, line.slice(0, 60), 6, 20 + i * 11, PAL.snow0);
}
