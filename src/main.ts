import { EventBus } from './contracts/events';
import { createDefaultSaveState } from './contracts/save-state';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) throw new Error('canvas #game не найден');
const context = canvas.getContext('2d');
if (!context) throw new Error('Canvas 2D недоступен');
const ctx: CanvasRenderingContext2D = context;
ctx.imageSmoothingEnabled = false;

const bus = new EventBus();
const save = createDefaultSaveState();

bus.on('act:transition', ({ act }) => {
  console.log(`[bus] переход в акт ${act}`);
});

function frame(): void {
  ctx.fillStyle = '#06080f';
  ctx.fillRect(0, 0, 320, 180);

  // Плейсхолдер термокороба
  ctx.fillStyle = '#ff7b00';
  ctx.fillRect(8, 8, 40, 24);

  ctx.fillStyle = '#dfe6e9';
  ctx.font = '8px monospace';
  ctx.fillText('БРАТИШКА — каркас T0', 56, 20);
  ctx.fillText(`акт ${save.currentAct}, деньги ${save.money} ₽`, 56, 32);

  requestAnimationFrame(frame);
}

frame();
bus.emit('act:transition', { act: save.currentAct });
