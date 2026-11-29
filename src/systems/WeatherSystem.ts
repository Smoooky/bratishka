/**
 * Falling snow (04-tech-spec §2 WeatherSystem). Sirens and fireworks come later.
 * Flakes live in screen space with a little parallax against the camera.
 */

import { BASE_HEIGHT, BASE_WIDTH } from '../config';

export interface Flake {
  x: number;
  y: number;
  speed: number;
  drift: number;
  size: 1 | 2;
  depth: number;
}

/** Small deterministic PRNG so the snow looks the same every run. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class WeatherSystem {
  readonly flakes: Flake[] = [];
  private readonly rand = mulberry32(31_12);
  private lastCamera = 0;
  private t = 0;

  constructor(count = 90) {
    for (let i = 0; i < count; i++) {
      const depth = this.rand();
      this.flakes.push({
        x: this.rand() * BASE_WIDTH,
        y: this.rand() * BASE_HEIGHT,
        speed: 0.25 + depth * 0.5,
        drift: this.rand() * Math.PI * 2,
        size: depth > 0.75 ? 2 : 1,
        depth,
      });
    }
  }

  update(cameraX: number): void {
    const camDelta = cameraX - this.lastCamera;
    this.lastCamera = cameraX;
    this.t++;
    for (const f of this.flakes) {
      f.y += f.speed;
      f.x += Math.sin(this.t / 40 + f.drift) * 0.2 - camDelta * (0.3 + f.depth * 0.7);
      if (f.y > BASE_HEIGHT) {
        f.y = -2;
        f.x = this.rand() * BASE_WIDTH;
      }
      if (f.x < -2) f.x += BASE_WIDTH + 4;
      if (f.x > BASE_WIDTH + 2) f.x -= BASE_WIDTH + 4;
    }
  }
}
