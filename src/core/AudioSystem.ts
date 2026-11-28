/** Звук (docs/09 §3, T6): Web Audio, процедурные SFX без внешних зависимостей. */

export interface SfxPreset {
  type: 'osc' | 'noise';
  freq?: number;
  freqEnd?: number;
  dur: number;
  vol: number;
}

/** Категории SFX (docs/03 §5). */
export const SFX_PRESETS: Record<string, SfxPreset> = {
  hit: { type: 'osc', freq: 180, freqEnd: 90, dur: 0.08, vol: 0.5 },
  hit_heavy: { type: 'osc', freq: 120, freqEnd: 55, dur: 0.18, vol: 0.7 },
  box: { type: 'noise', dur: 0.12, vol: 0.6 },
  cash: { type: 'osc', freq: 880, freqEnd: 1320, dur: 0.06, vol: 0.3 },
  step: { type: 'noise', dur: 0.05, vol: 0.15 },
  jump: { type: 'osc', freq: 300, freqEnd: 520, dur: 0.1, vol: 0.3 },
  ui: { type: 'osc', freq: 660, dur: 0.05, vol: 0.25 },
  siren: { type: 'osc', freq: 700, freqEnd: 500, dur: 0.6, vol: 0.2 },
  door: { type: 'noise', dur: 0.2, vol: 0.4 },
  heartbeat: { type: 'osc', freq: 70, freqEnd: 50, dur: 0.25, vol: 0.4 },
};

/** Приглушение музыки в диалоге (docs/03 §6.7: −6 дБ ≈ 0.5). */
export function duckGain(dialogActive: boolean): number {
  return dialogActive ? 0.5 : 1;
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private dialogActive = false;

  /** Инициализация по первому жесту (политика браузеров, docs/04 §5). */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.applyMaster();
      this.applyMusicDuck();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyMaster();
  }

  setDialogActive(active: boolean): void {
    this.dialogActive = active;
    this.applyMusicDuck();
  }

  playSfx(name: string): void {
    if (!this.ctx || !this.master || this.muted) return;
    const preset = SFX_PRESETS[name];
    if (!preset) return;
    this.synth(preset);
  }

  /** Музыка: заглушка до продакшна треков (T6-03 пост-13.12). */
  playMusic(_track: string): void {
    // Реализация — после появления .ogg-треков (docs/03 §6.5).
  }

  stopMusic(): void {
    // Пусто: источников нет.
  }

  private synth(p: SfxPreset): void {
    const ctx = this.ctx!;
    const master = this.master!;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(p.vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
    gain.connect(master);

    if (p.type === 'osc') {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(p.freq ?? 440, t);
      if (p.freqEnd) osc.frequency.exponentialRampToValueAtTime(p.freqEnd, t + p.dur);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + p.dur);
    } else {
      const length = Math.max(1, Math.floor(ctx.sampleRate * p.dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      src.start(t);
    }
  }

  private applyMaster(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }

  private applyMusicDuck(): void {
    if (this.musicGain) this.musicGain.gain.value = duckGain(this.dialogActive);
  }
}
