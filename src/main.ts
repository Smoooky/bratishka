import { BASE_HEIGHT, BASE_WIDTH } from './config';
import { startGame } from './game';
import { createPlatformAdapter } from './platform/createPlatformAdapter';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('Canvas #game not found');

canvas.width = BASE_WIDTH;
canvas.height = BASE_HEIGHT;

/** Integer scaling only (x2/x4/x6…) to keep pixels crisp. */
function fitCanvas(c: HTMLCanvasElement): void {
  const scale = Math.max(
    1,
    Math.floor(Math.min(window.innerWidth / BASE_WIDTH, window.innerHeight / BASE_HEIGHT)),
  );
  c.style.width = `${BASE_WIDTH * scale}px`;
  c.style.height = `${BASE_HEIGHT * scale}px`;
}

fitCanvas(canvas);
window.addEventListener('resize', () => fitCanvas(canvas));

startGame(canvas, createPlatformAdapter());
